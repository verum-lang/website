---
sidebar_position: 3
title: VBC Bytecode
description: "Verum documentation: VBC Bytecode."
---

# VBC — Verum Bytecode

VBC is Verum's unified intermediate representation. Every program
lowers to VBC; from there, the interpreter runs it directly (Tier 0)
or the AOT backend lowers it to LLVM IR (Tier 1). The same module
format also carries GPU kernels lowered through MLIR to PTX / HSACO /
SPIR-V / Metal.

## Quick start {#quick-start}

Run a compact loop and branch kernel through Tier 0 (`verum run --interp`) or inspect its lowered register bytecode with `verum build --emit-vbc`:

```verum
/// Small loop and branch sequence ideal for inspecting with `verum build --emit-vbc` or `verum run --interp`.
fn collatz_steps(mut n: Int) -> Int {
    let mut steps = 0;
    while n > 1 {
        if n % 2 == 0 {
            n = n / 2;
        } else {
            n = 3 * n + 1;
        }
        steps = steps + 1;
    }
    steps
}

fn main() {
    let steps = collatz_steps(6);
    assert_eq(steps, 8);
    print(f"vbc collatz_steps(6) = {steps}");
}
```

## Design goals

1. **Single IR** — VBC is both the bytecode and the lowering target;
   there is no separate MIR in the main pipeline.
2. **Typed** — every value and register has a type the verifier can
   check.
3. **CBGR-aware** — generation / epoch / capability checks are
   explicit opcodes (`Ref`, `Deref`, `ChkRef`, `RefChecked`,
   `RefUnsafe`, `DropRef`), so tier decisions survive all the way to
   the backend.
4. **Cubical-aware** — path types and transports have opcodes that
   the codegen erases to identity in release builds.
5. **Portable** — serialisable for distribution (compiled `.vbca` archives
   carry VBC + metadata + optional proof certificates).

## Inspecting VBC in practice {#inspecting-vbc}

| Goal | Command | Notes |
|---|---|---|
| Execute directly on the Tier 0 VBC interpreter | `verum run --interp src/main.vr` | Skips LLVM codegen for sub-second edit-run cycles |
| Check the compiler's VBC format version and archive compatibility | `verum vbc-version <ARCHIVE>` | Prints the VBC schema/format version of a `.vbca` archive |
| Measure per-phase compilation timings (including VBC lowering) | `verum build --timings` | Breaks down parse, typecheck, VBC lowering, and LLVM codegen |
| Inspect CBGR reference-tier promotion decisions | `verum analyze --escape` | Shows which `&T` references promote from `Ref` to `RefChecked` |

## Opcode map

The VBC tables declare **249 primary opcodes** and **973 sub-opcodes** across **20 extension tables** (`crates/verum_vbc/src/instruction.rs`).
These figures include reserved entries.

The top-level byte `0x82` is reserved. A cache slot cannot select a callee.

| Range          | Family                      | Representative opcodes |
|----------------|-----------------------------|------------------------|
| 0x00 – 0x0F    | Load / move / convert       | `Mov`, `LoadK`, `LoadI`, `LoadF`, `LoadTrue`, `LoadSmallI`, `Nop`, `CvtIF`, `CvtFI`, `CvtIC` |
| 0x10 – 0x1F    | Integer arithmetic & ext    | `AddI`, `SubI`, `MulI`, `DivI`, `ModI`, `NegI`, `AbsI`, `PowI`, `Inc`, `Dec`, `CvtToI`, `UDivI`, `UModI`, `Extended` (0x1F) |
| 0x20 – 0x2F    | Float arithmetic & extended | `AddF`, `SubF`, `MulF`, `DivF`, `NegF`, `PowF`, `MathExtended` (0x29), `SimdExtended` (0x2A), `CharExtended` (0x2B) |
| 0x30 – 0x3F    | Bitwise + generic arith     | `Band`, `Bor`, `Bxor`, `Bnot`, `Shl`, `Shr`, `Ushr`, `AddG`, `SubG`, `MulG`, `DivG` |
| 0x40 – 0x4F    | Compare                     | `EqI`/`NeI`/`LtI`/`LeI`/`GtI`/`GeI`, `EqF`/`NeF`/`LtF`/`LeF`/`GtF`/`GeF`, `EqG`, `CmpG`, `EqRef`, `CmpExtended` (0x4F) |
| 0x50 – 0x5F    | Control flow                | `Jmp`, `JmpIf`, `JmpNot`, `JmpEq`/`Ne`/`Lt`/`Le`/`Gt`/`Ge`, `Ret`, `RetV`, `Call`, `TailCall`, `CallM`, `CallClosure`, `CallR` |
| 0x60 – 0x6F    | Objects / collections       | `New`, `NewG`, `GetF`, `SetF`, `GetE`, `SetE`, `Len`, `NewArray`, `NewList`, `ListPush`, `ListPop`, `NewMap`, `MapGet`, `MapSet`, `MapContains`, `Clone` |
| **0x70 – 0x77**| **CBGR references**         | **`Ref`, `RefMut`, `Deref`, `DerefMut`, `ChkRef`, `RefChecked`, `RefUnsafe`, `DropRef`** |
| 0x78 – 0x7F    | CBGR / text / typed refs    | `CbgrExtended` (0x78), `TextExtended` (0x79), `RefLocal` (0x7A), `RefObj` (0x7B), `RefCheckedMut` (0x7C), `RefUnsafeMut` (0x7D) |
| 0x80 – 0x8F    | Generic dispatch            | `CallG`, `CallV`, `MakeVariant`, `SetVariantData`, `GetVariantData`, `GetTag`, `NewClosure`, `GetVariantDataRef`, `TypeOf`, `MakePi`, `MakeSigma`, `MakeWitness` |
| 0x90 – 0x9F    | Pattern matching & logic    | `IsVar`, `AsVar`, `Unpack`, `Pack`, `Switch`, `MatchGuard`, `And`, `Or`, `Xor`, `Not`, `IsType` |
| 0xA0 – 0xAF    | Async / structured concurrency | `Spawn`, `Await`, `Yield`, `Select`, `Join`, `FutureReady`, `FutureGet`, `AsyncNext`, `NurseryInit`/`Spawn`/`Await`/`Cancel`/`Config`/`Error`, `AsyncYield` |
| 0xB0 – 0xBF    | Context / capability / meta | `CtxGet`, `CtxProvide`, `CtxEnd`, `PushContext`, `PopContext`, `Attenuate`, `HasCapability`, `RequireCapability`, `MetaEval`, `MetaQuote`, `MetaSplice`, `MetaReflect`, `FfiExtended` (0xBC), `ArithExtended` (0xBD), `LogExtended` (0xBE), `MemExtended` (0xBF) |
| 0xC0 – 0xCF    | Iteration / text / set      | `IterNew`, `IterNext`, `GenCreate`, `GenNext`, `GenHasNext`, `ToString`, `Concat`, `NewSet`, `SetInsert`, `SetContains`, `SetRemove`, `CharToStr`, `NewRange`, `NewDeque`, `Push`, `Pop` |
| 0xD0 – 0xDF    | Exceptions / contracts / cubical / channels | `Throw`, `TryBegin`, `TryEnd`, `GetException`, `Spec`, `Guard`, `Assert`, `Panic`, `Unreachable`, `DebugPrint`, `Requires`, `Ensures`, `Invariant`, `NewChannel`, **`CubicalExtended` (0xDE)**, `DebugDF` (0xDF) |
| 0xE0 – 0xEF    | Syscalls / atomics / autodiff | `SyscallLinux`, `Mmap`, `Munmap`, `AtomicLoad`, `AtomicStore`, `AtomicCas`, `AtomicFence`, `IoSubmit`, `IoPoll`, `TlsGet`, `TlsSet`, `GradBegin`, `GradEnd`, `GradCheckpoint`, `GradAccumulate`, `GradStop` |
| 0xF0 – 0xF3    | System / time / Mach / sync | `TimeExtended` (0xF0), `SysExtended` (0xF1), `MachExtended` (0xF2), `SyncExtended` (0xF3) |
| 0xF8 – 0xFD    | GPU / tensor / ML           | `GpuExtended` (0xF8), `GpuSync` (0xF9), `GpuMemcpy` (0xFA), `GpuAlloc` (0xFB), `TensorExtended` (0xFC), `MlExtended` (0xFD) |

Opcode slots `0xF4–0xF7` and `0xFE–0xFF` are unassigned. Legacy
top-level tensor opcodes were consolidated into `TensorExtended`
(`0xFC`), freeing `0xF0–0xF3` for platform time, OS/runtime, Mach VM,
and synchronization extensions.

### Extended opcode tables

Primary prefix opcodes dispatch into second-byte sub-opcode tables:

- **`TimeExtended` (0xF0)** — monotonic, realtime, raw-monotonic,
  thread/process CPU clocks, nanosecond/millisecond sleep, and
  `Rdtscp` (`TimeSubOpcode`, 8 ops).
- **`SysExtended` (0xF1)** — PID/TID, `Mmap`/`Munmap`/`Madvise`,
  entropy and RNG, Linux signal watch, execution-tier query, backtrace
  frames, environment/argv, context-slot operations, and I/O readiness
  waits (`SysSubOpcode`, 32 ops).
- **`MachExtended` (0xF2)** — Darwin Mach VM (`VmAllocate`,
  `VmDeallocate`, `VmProtect`), Mach semaphores, error strings, and
  `SleepUntil` (`MachSubOpcode`, 9 ops).
- **`SyncExtended` (0xF3)** — futex wait/wake, spinlocks, park/unpark,
  waitgroups, atomic RMW, thread/compiler fences, and TLS slot access
  (`SyncSubOpcode`, 23 ops).
- **`TensorExtended` (0xFC)** — unified tensor instruction namespace
  backed by `TensorSubOpcode` (152 ops: matmul, batch matmul,
  convolution, einsum, softmax, layer norm, batch norm, reductions,
  indexing, regex/geometry helpers) and the overflow table
  `TensorExtSubOpcode` (17 ops: `RmsNorm`, `FlashAttention`, `Fft`,
  `Scatter`, contiguous views, permission hooks).
- **`GpuExtended` (0xF8)** — kernel launch, sync, memcpy, stream and
  event management, device allocation (`GpuSubOpcode`, 97 ops).
- **`CubicalExtended` (0xDE)** — path / interval / univalence
  (`CubicalSubOpcode`, 19 ops): `PathRefl`, `PathLambda`, `PathApp`,
  `PathSym`, `PathTrans`, `PathAp`, `Transport`, `Hcomp`,
  `IntervalI0`, `IntervalI1`, `IntervalMeet`, `IntervalJoin`,
  `IntervalRev`, `Ua`, `UaInv`, `EquivFwd`, `EquivBwd`, `GlueEmpty`, `Unglue`.
- **`SimdExtended` (0x2A)** — 67 SIMD ops including `VecSplat`,
  `VecLoad`, `VecAdd`, `VecFma`, `VecShuffle`, `VecReduce`, gather /
  scatter. Variant count pinned by the
  `simd_meta_count_pinned_at_sixty_seven` regression test on
  `SimdSubOpcode::ALL`.
- **`MathExtended` (0x29)**, **`LogExtended` (0xBE)**,
  **`FfiExtended` (0xBC)**, **`MemExtended` (0xBF)**, **`ArithExtended`
  (0xBD)**, **`CharExtended` (0x2B)**, **`TextExtended` (0x79)**,
  **`CbgrExtended` (0x78)**, **`CmpExtended` (0x4F)**,
  **`MlExtended` (0xFD)** — per-family extensions.
- **`Extended` (0x1F)** — general-purpose extension byte for
  first-class instructions that do not fit any single family
  namespace (`ExtendedSubOpcode`, 109 ops). Wire format
  `[0x1F] [sub_op:u8] [operands...]`. Sub-op `0x00` is reserved as a
  forward-compatibility anchor; encoders do not emit it, and decoders
  accept it as a no-op.

#### Extended-operand length prefix

Length-prefixed families include arithmetic, FFI, memory, CBGR,
tensors and GPU operations. Their wire layout is:

```text
[opcode:u8] [sub_op:u8] [varint(operand_byte_count)] [operand bytes]
```

The byte count lets a structural decoder locate the following
instruction even when it only needs to copy the payload. The
general-purpose `Extended` opcode uses a different format whose
sub-opcode determines the operands directly.

At execution time each register, integer and floating-point operand
must fit inside the current function. A truncated operand raises
`InvalidBytecode` at its starting program counter, even when another
function follows immediately in the module.

### Slice opcodes (`CbgrExtended` 0x00–0x0A)

Slices in VBC are `FatRef` values that carry `(ptr, len, elem_size)`
metadata in the `reserved` field (`0 = NaN-boxed Value`,
`1/2/4/8 = raw integer stride`, `0x84/0x88 = packed floats`). The
corresponding sub-ops:

| Sub-op             | Code  | Format                                   | Notes |
|--------------------|-------|------------------------------------------|-------|
| `RefSlice`         | 0x00  | `dst, src, start, len`                   | Sub-ref from an array/list; infers stride from the source ObjectHeader. |
| `RefInterior`      | 0x01  | `dst, base, field_offset:u32`            | Struct interior ref. |
| `RefArrayElement`  | 0x02  | `dst, base, index`                       | Array element ref. |
| `RefTrait`         | 0x03  | `dst, src, vtable_id:u32`                | Trait-object fat pointer. |
| `Unslice`          | 0x04  | `dst, slice_ref`                         | Extract the raw pointer. |
| `SliceLen`         | 0x05  | `dst, slice_ref`                         | Reads `metadata` from the FatRef. |
| `SliceGet`         | 0x06  | `dst, slice_ref, index`                  | Stride-aware (respects `reserved`). |
| `SliceGetUnchecked`| 0x07  | `dst, slice_ref, index`                  | Same, no bounds check. |
| `SliceSubslice`    | 0x08  | `dst, src, start, end`                   | Stride-aware subslicing. |
| `SliceSplitAt`     | 0x09  | `dst1, dst2, src, mid`                   | Two FatRefs `[0..mid)` / `[mid..len)`. |
| `RefSliceRaw`      | 0x0A  | `dst, ptr, len, stride:u8`               | Build a FatRef starting at the raw pointer with the specified element stride (1, 2, 4 or 8 bytes). |

`TextSubOpcode::AsBytes` (`0x34`, under `TextExtended` 0x79) is the
dispatch target for `text.as_bytes()` regardless of whether the
value is a NaN-boxed small string or a heap-allocated `Text`. It
materialises a byte-slice `FatRef` with `elem_size = 1`, copying the
six inline bytes of a small string into a fresh heap buffer so the
returned reference has a stable address.

The largest tables are `TensorSubOpcode` (152), `ExtendedSubOpcode`
(109), `GpuSubOpcode` (97), `MathSubOpcode` (84), `MlSubOpcode` (70),
`MemSubOpcode` (67), `SimdSubOpcode` (67), `ArithSubOpcode` (64), and
`CbgrSubOpcode` (60).

## Module format

A VBC module has a self-describing layout:

```
header:
  magic:        "VBC1"
  version:      (major, minor)
  flags:        bitfield
  module_name_offset: string-table offset
string_table:   unique UTF-8 strings, with the empty string at offset 0
type_table:     list of interned types
const_table:    list of interned constants
function_table: list of function definitions
  each function:
    name, signature, local types, bytecode, debug info
proof_certificates:  optional — for @verify(certified)
metadata:            module-level attributes
```

Module bytecode supports LZ4 and Zstd compression. Loading constructs
decoded tables and bytecode; the format does not promise zero-copy
deserialisation.

### Archive compatibility and field visibility

The current VBC binary module format is **`2.157`** (`VERSION_MAJOR = 2`,
`VERSION_MINOR = 157` in `crates/verum_vbc/src/format.rs`). The outer
`.vbca` archive container carries its own version, **`1.2`**
(`ARCHIVE_VERSION_MAJOR = 1`, `ARCHIVE_VERSION_MINOR = 2` in
`crates/verum_vbc/src/archive.rs`), which adds compressed shared
constant/type byte-range pages (`ArchiveFlags::SHARED_BASE`, decoded
via `crates/verum_vbc/src/archive/compact.rs`) with reversible
byte-predictor delta runs so modules inside an archive reuse common
table prefixes without re-storing identical bytes.

Compiler metadata sidecars use the sharded, demand-loaded **`VRMETA2`**
format (`b"VRMETA2\0"`, schema **v51**, `CORE_METADATA_VERSION = 51`
in `crates/verum_types/src/core_metadata.rs` and
`core_metadata_index.rs`). A 64-byte header exposes an O(1) BLAKE3
content hash followed by a zstd-compressed metadata directory and
per-module zstd shards that are verified against their per-shard
BLAKE3 digest and decoded lazily on first access. Metadata caches
whose schema version does not match the consuming compiler are
rejected and must be regenerated from source.

String offset zero always identifies the empty string. Nonempty names
have distinct offsets; the module header identifies its name through
`module_name_offset`. String entries have unique, contiguous byte
offsets. Loading rejects tables with a missing empty-string entry,
duplicate strings or inconsistent offsets, rather than guessing which
declaration an offset was intended to name. Rebuild affected archives
from source with the current toolchain; changing the version header
cannot repair ambiguous identities.

Since VBC 2.25, field descriptors carry full declared visibility,
including restrictions to a cog or module scope. Modules from before
VBC 2.25 decode without this declaration policy; an absent policy
remains unknown because the older coarse visibility flag cannot
reconstruct it. Passing a format compatibility check therefore does
not establish the field access policy needed by the compiler.

If the compiler reports unknown archived or declaration visibility and
asks to rebuild the declaring cog, rebuild that cog from source with
the current toolchain using
[`verum cog precompile`](/docs/reference/cli-commands#verum-cog-precompile).
Rebuilding preserves the source declarations' policies in the new
archive; changing an archive's version header does not supply missing
metadata.

### Callable declarations and environments

Source metadata distinguishes the callable requirement `F: fn(A) -> B`
from the exact type equation `where F = fn(A) -> B`. A callable
requirement checks whether an argument satisfies the declared call
contract; it does not replace that argument's identity with the
signature. VBC preserves this distinction in retained function, type
and implementation declarations (introduced in VBC 2.64 and carried
forward in 2.155). Older carriers that cannot establish the
distinction are rejected; unrelated, unambiguous declarations do not
require that newer source representation.

Closure creation carries its declared capture types, lexical type
arguments and an explicit environment ownership contract (added in
VBC 2.63). A function signature alone does not establish who owns its
captures. The interpreter copies immutable captures through the shared
typed-copy transaction and retains the resulting environment across
callable copies; the final owner destroys its captures. Missing,
inconsistent or unsupported evidence is a refusal. See
[closures](/docs/language/functions#closures) for the native and
mutable-capture boundaries.

### Scoped polymorphic function types

Rank-2 type parameters have explicit lexical scope. Under a binder
introducing `N` parameters, IDs below `N` refer to local parameters;
ID `N + k` refers to parameter `k` of the enclosing scope. Nested
binders apply the same rule. Substitution preserves locally quantified
parameters and shifts free parameters when crossing a binder, so an
outer type cannot capture a local one.

Since VBC 2.35, type tag `0x0C` encodes this representation in both
module signatures and instruction operands. The earlier rank-2 tags,
`0x09` in module tables and `0x08` in instructions, are rejected
because they did not distinguish these scopes. Changing a header
cannot repair the missing distinction: rebuild the cog and
standard-library artifacts from source with the matching compiler.
Other supported legacy type encodings retain their meaning.

JSON type carriers use `ScopedRank2Function`; the old `Rank2Function`
name is rejected. Unversioned binary serde encodings cannot
distinguish the two meanings and are refused for rank-2 types. Binary
tools must use the versioned VBC codec. Source-use signature seals
also use that canonical type encoding and a dedicated hash domain; an
earlier seal cannot authorise changed scope semantics.

### Source body presence

Since VBC 2.24, function descriptors use flag bit 3 to record whether
the source declaration has a body. An empty block counts as a body; a
forward declaration does not. Synthetic descriptors and modules from
older format versions do not establish this fact. Readers do not
infer it from nonempty bytecode: a forward declaration can contain a
generated return instruction.

Archive loading preserves this information for numeric method
selection. It identifies a declared source body, without establishing
its return storage, ownership behavior or correctness. See
[numeric method dispatch](/docs/stdlib/base#method-dispatch-surface).

## Module-load trust boundary

Loading a `.vbc` module crosses a trust boundary: the bytes might
have come from this process's own compiler (trusted) or from disk,
network, or a shared cog archive (untrusted). The runtime exposes
**two load tiers** so each call site declares its trust assumption
explicitly.

### Lenient load (trusted source)

The lenient tier does structural decode + the V-LLSI
"interpretable?" flag check, nothing else. Use it when the
bytecode comes from the compiler that is running right now — for
example, after `verum run` builds a program in-process and hands
the freshly-emitted bytecode straight to the interpreter. Running
the validator on bytecode whose provenance is already trusted would
be wasted work.

### Validated load (untrusted source)

The validated tier runs four passes before the module is allowed to
execute:

1. **Structural decode** — same as the lenient tier.
2. **Content-hash verification.** The header carries a BLAKE3
   fingerprint over the bytes after the header. At load time the
   runtime recomputes the fingerprint and rejects any mismatch.
   This catches single-bit tampering on the disk artifact. The check
   runs **before decompression**, since the hash covers the raw
   on-wire bytes — tampering is caught without paying the
   decompression cost first.
3. **Dependency-hash verification.** An independent fingerprint
   of the cog-distribution dependency graph (a BLAKE3 over the
   concatenated dependency hashes). Lets a build cache,
   reproducibility checker, or cog resolver compare two modules'
   dependency trees in `O(1)` without walking the full dependency
   table.
4. **Per-instruction bytecode validation.** Walks every
   function's bytecode and rejects:
   - Out-of-range function references in `Call` / `TailCall` /
     `CallG` / `NewClosure`.
   - **Call-arity mismatches** — every call site's argument count
     must match the target's declared parameter count.
   - Register references past the function's declared register
     file size.
   - Branch offsets (`Jmp` / `JmpIf` / `JmpNot` / `JmpCmp` /
     `Switch` / `TryBegin`) that fall outside the function's
     bytecode region, or that land mid-instruction in another
     instruction's operand stream.
   - Out-of-range constant-pool, string-table, or type-table
     references.
   - Decoder failures mid-stream (a function's bytecode-byte
     count too small for the encoded instruction sequence).

When the validator finds multiple defects, the diagnostic is
rendered as a numbered list — full forensic detail rather than a
count-only summary.

Use the validated tier whenever bytecode comes from anywhere other
than the compiler in this process: archives loaded from disk,
modules pulled from a cog registry, files passed on the command
line, network-loaded bytecode, or IPC-shared modules. The cost is
`O(N)` in total bytes (hash) + `O(M)` in instruction count, paid
once at load. Execution checks each operand against the active
function.

### Encoding-layer defenses

The four-pass validated load above operates on already-decoded
bytes. Further defenses live one layer down — at the byte decoder
and archive reader themselves:

#### Full-width variable-length integers

An unsigned VBC integer uses up to ten bytes. Each of the first nine
contributes seven payload bits. If a tenth byte is present, its only
legal values are `0x00` and `0x01`. A larger payload would exceed 64
bits, and a continuation bit would require an eleventh byte. Nine
`0xff` bytes followed by `0x01` encode `u64::MAX`. The same bytes
encode `i64::MIN` when the instruction calls for a ZigZag signed
integer.

The archive and interpreter enforce this width rule. Short values can
still have longer encodings (for example, both `00` and `80 00` decode
to zero). Systems that need a unique byte representation should use
the encoder's shortest form.

#### Hostile-size allocation guards

Interpreter dispatch handlers that construct an allocation `Layout`
from bytecode operands (`CbgrAlloc` in `ffi_extended.rs`; `GpuAlloc`,
`MallocManaged`, `GpuMemAlloc`, `Free` in `gpu.rs`) handle hostile
sizes near `isize::MAX` without panicking or silently downgrading to
a smaller layout:

- **Allocation paths** return a null pointer on layout failure (the
  standard allocation-failure contract).
- **Deallocation paths** refuse to call `dealloc` with a mismatched
  layout, falling back safely if layout reconstruction ever fails.

#### Archive memory-amplification bounds

A compiled `.vbca` archive on disk is a directory of module entries;
the header carries `module_count`, and each index entry declares
`name_len`, `dep_count`, and `data_size`. Without bounds these
attacker-controlled sizes could turn a 32-byte hostile header into a
multi-terabyte allocation request before the payload is read.

[`verum cog precompile`](/docs/reference/cli-commands#verum-cog-precompile)
produces compiled `.vbca` archives.
[`verum package publish`](/docs/tooling/cog-packages#source-archive)
sends compressed source tarballs using a separate publication format.

The deserializer enforces architectural upper bounds **before any
allocation** (`crates/verum_vbc/src/archive.rs`):

- **`MAX_MODULES_PER_ARCHIVE = 65 536`** — archives exceeding this
  module count, including a header claiming `u32::MAX`, are rejected
  at the header gate.
- **`MAX_MODULE_NAME_BYTES   = 16 KB`** — module names are
  dotted paths; 16 KB holds roughly 1 000 segments.
- **`MAX_DEPS_PER_MODULE     = 4 096`** — rejects implausible
  per-module dependency counts.
- **`MAX_MODULE_DATA_BYTES   = 1 GB`** — single-module bytecode
  beyond 1 GB is refused.

Each rejection error names the offending field for immediate triage.

#### Module-table memory-amplification bounds

The per-module deserializer enforces the same class of defense one
layer down (`crates/verum_vbc/src/deserialize.rs`): a module header
declares four `*_count` fields — `type_table_count`,
`function_table_count`, `constant_pool_count`, and
`specialization_table_count` — each capped at **`1 048 576`**
(`MAX_*_ENTRIES = 1 << 20`) before any table buffer is allocated.
Violations return a typed `TableTooLarge { field, count, max }` error.

#### Descriptor-level memory-amplification bounds

Each type, function, and specialization descriptor carries
varint-encoded counts that are bounded before any per-descriptor
collection is allocated:

- **`MAX_TYPE_PARAMS_PER_DESCRIPTOR     = 64`** — matches the
  front-end recursion cap.
- **`MAX_FIELDS_PER_DESCRIPTOR          = 4 096`**
- **`MAX_VARIANTS_PER_DESCRIPTOR        = 4 096`**
- **`MAX_METHODS_PER_PROTOCOL_IMPL      = 4 096`**
- **`MAX_ASSOC_TYPES_PER_PROTOCOL_IMPL  = 256`**

Nested per-parameter, per-variant, and per-type-ref counts carry
tighter bounds:

- **`MAX_BOUNDS_PER_TYPE_PARAM       = 64`** — protocol bounds
  on a type parameter (`fn f<T: P + Q>`).
- **`MAX_FIELDS_PER_VARIANT          = 1 024`** — per-variant
  struct fields (`Some { a, b, c }`).
- **`MAX_TYPE_REF_INSTANTIATION_ARGS = 64`** — generic
  instantiation arity (`MyType<Int, Text, …>`).
- **`MAX_FN_TYPE_REF_PARAMS          = 256`** — function-type
  signature parameter count.
- **`MAX_FN_TYPE_REF_CONTEXTS        = 32`** — function-type
  context list (`using [Logger, Database, …]`).

#### Bytecode-section bounds

Compressed bytecode sections cap `uncompressed_size` before
decompression allocation:

- **`MAX_DECOMPRESSED_BYTECODE_BYTES = 1 GB`** — rejects inflated
  length headers before reserving decompression buffers.

Zero-size bytecode sections are rejected at entry and section offset
arithmetic uses checked addition throughout.

### Implementation surface (Rust)

The trust boundary is exposed on the `verum_vbc` crate as lenient/validated
pairs (`deserialize_module` / `deserialize_module_validated` and
`Interpreter::try_new` / `try_new_validated`), while
`VbcArchive::load_module` unconditionally calls
`deserialize_archive_member_validated`. Validation failure surfaces as
`InterpreterError::ValidationFailed { module_name, reason }`, where
`reason` carries the rendered defect list.

### Codegen-time validation

Beyond load-time validation, the codegen pipeline runs the same
structural validator against every freshly-built module before
returning it to the caller. The gate is `CodegenConfig.validate`,
defaulting to `true` so production builds always get the safety net:

| Field | Default | What it does |
|-------|---------|--------------|
| `validate` | `true` | After `build_module()` constructs the final `VbcModule` from accumulated codegen state, `finalize_module` calls `validate::validate_module(&module)` (strict mode). Validator failures surface as `CodegenError::internal` with the module name and the underlying diagnostic embedded in the message. |

Toggle off via `config.validate = false` only when the caller has
already validated upstream (for example, an incremental rebuild
re-using a previously-validated module). The validator runs in
`O(module-size)`.

## Interpreter

The bytecode interpreter (`verum_vbc::interpreter`) dispatches via a
table split across **89 handler files** under
`crates/verum_vbc/src/interpreter/dispatch_table/handlers/` (75
top-level files including `mod.rs`, plus 14 nested across
`arith_extended/`, `extended/`, `memory_collections/`, `scalar_leaf/`,
and `scalar_run/`), grouped by family:

- `cbgr.rs` + `cbgr_helpers.rs` — `Ref` / `Deref` / tier checks and
  `CbgrExtended` (`0x78`).
- `cubical.rs` — `0xDE` sub-ops (erased at AOT codegen; executed
  directly in the interpreter / REPL).
- `time_extended.rs`, `sys_extended.rs`, `mach_extended.rs`,
  `sync_extended.rs` — `0xF0–0xF3` timing, OS/runtime, Mach VM, and
  synchronization sub-opcodes.
- `tensor_extended.rs` — `0xFC` unified tensor sub-opcodes
  (`TensorSubOpcode` and `TensorExtSubOpcode`).
- `ml_extended.rs` — `0xFD` ML sub-opcodes.
- `gpu.rs` — `0xF8–0xFB` GPU dispatch (executed through a CPU
  simulator in the interpreter).
- `method_dispatch.rs` + `object_dispatch.rs` — protocol and object
  method resolution.
- `async_nursery.rs` + `async_runtime.rs` — `0xA0–0xAF` structured
  concurrency.
- `context.rs` + `ctx_runtime.rs` — `0xB0–0xB7` capability and
  context stack.
- `meta.rs` — `0xB8–0xBB` compile-time reflection and quoting.
- Remaining per-family handlers cover integer/float/generic
  arithmetic, bitwise ops, comparisons, control flow, calls, typed
  copy/retain, collections (`list_storage.rs`, `deque_storage.rs`,
  `text_storage.rs`), iterators, generators, exceptions, file/net/
  process/stdio/env/path runtime bridges, and SIMD.

Execution state lives in `interpreter::state` — a register file, a
call stack, the CBGR heap, and the context stack.

## AOT lowering

`verum_codegen::llvm::vbc_lowering` walks VBC and emits equivalent
LLVM IR. Tier-aware CBGR lowering maps `verum_vbc::types::CbgrTier`
(`Tier0` / `Tier1` / `Tier2`) to `RefTier` (`Tier0` / `Tier1` / `Tier2`)
based on the reference's opcode (`Ref` vs `RefChecked` vs `RefUnsafe`).
Cubical opcodes lower to identity / passthrough (proof erasure).

Array call bindings retain generic element access until physical
storage is established. LLVM lowering derives that storage from the
selected executable producer, not the declared array shape or
source-body flag. Its bounded analysis distinguishes list and packed
results and refuses unsupported parameter or control-flow cases; see
[storage of array call results](/docs/architecture/codegen#storage-of-array-call-results).

## GPU lowering

`@device(gpu)` functions route through `verum_codegen::mlir` instead
of LLVM — `TensorExtended` (`0xFC`) operations such as
`BatchMatmul`, `Conv`, and `FlashAttention` lower through
`verum.tensor` → `linalg` → `gpu` dialect → PTX / HSACO / SPIR-V /
Metal. See **[codegen → MLIR backend](/docs/architecture/codegen#mlir-backend)**.

## Proof-carrying code

When `@verify(certified)` is set, VBC includes proof certificates:

```
certificate:
  obligation:   SMT obligation hash
  proof_term:   serialised proof (size varies)
  verifier:     "backend-a" | "backend-b" | "portfolio" | "manual"
  signed_by:    build identity
```

Downstream consumers can trust the certificate and skip verification,
re-check the proof offline via `verum_proof`, or re-verify with a
fresh solver run.

## Inspection

Generate a human-readable VBC dump as part of a build:

```bash
verum build --emit-vbc
```

The dump is written beside the input file as `<input>.vbc.txt`
(`input.with_extension("vbc.txt")`). For per-phase breakdown, add
`--timings`.

## See also

- **[Compilation pipeline](/docs/architecture/compilation-pipeline)**
  — VBC is emitted in Phase 5.
- **[Codegen](/docs/architecture/codegen)** — VBC → LLVM / MLIR.
- **[Runtime tiers](/docs/architecture/runtime-tiers)** — Tier 0
  interpretation vs Tier 1 AOT.
- **[CBGR internals](/docs/architecture/cbgr-internals#vbc-tier-opcodes)**
  — the 0x70–0x77 (and typed-ref 0x7A–0x7D) opcodes in detail.
