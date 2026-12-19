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

## Opcode map

The VBC instruction set comprises roughly 350 primary opcodes
plus several extended opcode tables for arithmetic, tensor
operations, cubical primitives, and CBGR tier lowering.

| Range          | Family                      | Representative opcodes |
|----------------|-----------------------------|------------------------|
| 0x00 – 0x0F    | Load / move / convert       | `Mov`, `LoadK`, `LoadI`, `LoadF`, `LoadTrue`, `LoadSmallI`, `Nop`, `CvtIF`, `CvtFI`, `CvtIC` |
| 0x10 – 0x1F    | Integer arithmetic          | `AddI`, `SubI`, `MulI`, `DivI`, `ModI`, `NegI`, `AbsI`, `PowI`, `Inc`, `Dec`, `CvtToI` |
| 0x20 – 0x2F    | Float arithmetic & extended | `AddF`, `SubF`, `MulF`, `DivF`, `NegF`, `PowF`, `MathExtended` (0x29), `SimdExtended` (0x2A), `CharExtended` (0x2B) |
| 0x30 – 0x3F    | Bitwise + generic arith     | `Band`, `Bor`, `Bxor`, `Bnot`, `Shl`, `Shr`, `Ushr`, `AddG`, `SubG`, `MulG`, `DivG` |
| 0x40 – 0x4F    | Compare                     | `EqI`/`NeI`/`Lt`/`Le`/`Gt`/`Ge` (int + float), `EqG`, `CmpG`, `EqRef`, `CmpExtended` (0x4F) |
| 0x50 – 0x5F    | Control flow                | `Jmp`, `JmpIf`, `JmpNot`, `JmpEq`/`Ne`/`Lt`/`Le`/`Gt`/`Ge`, `Ret`, `RetV`, `Call`, `TailCall`, `CallM`, `CallClosure`, `CallR` |
| 0x60 – 0x6F    | Objects / collections       | `New`, `NewG`, `GetF`, `SetF`, `GetE`, `SetE`, `Len`, `NewArray`, `NewList`, `ListPush`, `ListPop`, `NewMap`, `MapGet`, `MapSet`, `MapContains`, `Clone` |
| **0x70 – 0x77**| **CBGR references**         | **`Ref`, `RefMut`, `Deref`, `DerefMut`, `ChkRef`, `RefChecked`, `RefUnsafe`, `DropRef`** |
| 0x78 – 0x7F    | CBGR / text extensions      | `CbgrExtended` (0x78), `TextExtended` (0x79) |
| 0x80 – 0x8F    | Generic dispatch            | `CallG`, `CallV`, `CallC`, `SizeOfG`, `AlignOfG`, `Instantiate`, `MakeVariant`, `SetVariantData`, `GetVariantData`, `GetTag`, `NewClosure`, `GetVariantDataRef`, `TypeOf` |
| 0x90 – 0x9F    | Pattern matching & logic    | `IsVar`, `AsVar`, `Unpack`, `Pack`, `Switch`, `MatchGuard`, `And`, `Or`, `Xor`, `Not` |
| 0xA0 – 0xAF    | Async / structured concurrency | `Spawn`, `Await`, `Yield`, `Select`, `Join`, `FutureReady`, `FutureGet`, `AsyncNext`, `NurseryInit`/`Spawn`/`Await`/`Cancel`/`Config`/`Error` |
| 0xB0 – 0xBF    | Context / capability / meta | `CtxGet`, `CtxProvide`, `CtxEnd`, `PushContext`, `PopContext`, `Attenuate`, `HasCapability`, `RequireCapability`, `MetaEval`, `MetaQuote`, `MetaSplice`, `MetaReflect`, `FfiExtended` (0xBC), `ArithExtended` (0xBD), `LogExtended` (0xBE), `MemExtended` (0xBF) |
| 0xC0 – 0xCF    | Iteration / text / set      | `IterNew`, `IterNext`, `GenCreate`, `GenNext`, `GenHasNext`, `ToString`, `Concat`, `NewSet`, `SetInsert`, `SetContains`, `SetRemove`, `CharToStr`, `NewRange`, `NewDeque`, `Push`, `Pop` |
| 0xD0 – 0xDF    | Exceptions / contracts / cubical / channels | `Throw`, `TryBegin`, `TryEnd`, `GetException`, `Spec`, `Guard`, `Assert`, `Panic`, `Unreachable`, `DebugPrint`, `Requires`, `Ensures`, `Invariant`, `NewChannel`, **`CubicalExtended` (0xDE)**, `DebugDF` (0xDF) |
| 0xE0 – 0xEF    | Syscalls / atomics / autodiff | `SyscallLinux`, `Mmap`, `Munmap`, `AtomicLoad`, `AtomicStore`, `AtomicCas`, `AtomicFence`, `IoSubmit`, `IoPoll`, `TlsGet`, `TlsSet`, `GradBegin`, `GradEnd`, `GradCheckpoint`, `GradAccumulate`, `GradStop` |
| 0xF0 – 0xFF    | Tensor / GPU / ML           | `TensorNew`, `TensorBinop`, `TensorUnop`, `TensorMatmul`, `TensorReduce`, `TensorReshape`, `TensorTranspose`, `TensorSlice`, `GpuExtended` (0xF8), `GpuSync`, `GpuMemcpy`, `GpuAlloc`, `TensorExtended` (0xFC), `MlExtended` (0xFD), `TensorFull` (0xFE), `TensorFromSlice` (0xFF) |

### Extended opcode tables

Several primary opcodes are prefixes into second-byte tables:

- **`CubicalExtended` (0xDE)** — path / interval / univalence.
  `PathRefl`, `PathLambda`, `PathApp`, `PathSym`, `PathTrans`,
  `PathAp`, `Transport`, `Hcomp`, `IntervalMeet`, `IntervalJoin`,
  `IntervalRev`, `Ua`, `UaInv`, `EquivFwd`, `EquivBwd`.
- **`SimdExtended` (0x2A)** — 67 SIMD ops including `VecSplat`,
  `VecLoad`, `VecAdd`, `VecFma`, `VecShuffle`, `VecReduce`, gather /
  scatter.  Variant count pinned by the `simd_meta_count_pinned_at_
  sixty_seven` drift-test on `SimdSubOpcode::ALL`.
- **`TensorExtended` (0xFC)** — attention, softmax, layernorm,
  batchnorm, einsum, conv, the flash-attention intrinsic.
- **`GpuExtended` (0xF8)** — kernel launch, sync, memcpy, stream
  management, device allocation.
- **`MathExtended` (0x29)**, **`LogExtended` (0xBE)**,
  **`FfiExtended` (0xBC)**, **`MemExtended` (0xBF)**, **`ArithExtended`
  (0xBD)**, **`CharExtended` (0x2B)**, **`TextExtended` (0x79)**,
  **`CmpExtended` (0x4F)**, **`MlExtended` (0xFD)** — per-family
  extensions.
- **`Extended` (0x1F)** — general-purpose extension byte for
  first-class instructions that don't fit any family namespace.
  Wire format `[0x1F] [sub_op:u8] [operands...]`. Sub-op `0x00`
  is reserved as a forward-compat anchor; encoders must not emit
  it, decoders accept it as a no-op so future extensions land
  cleanly without breaking older interpreters. Carved out of a
  previously-reserved opcode slot during an opcode-space audit.

#### Extended-operand length prefix

Length-prefixed families include arithmetic, FFI, memory, CBGR, tensors and GPU operations. Their wire layout is

```text
[opcode:u8] [sub_op:u8] [varint(operand_byte_count)] [operand bytes]
```

The byte count lets a structural decoder locate the following instruction even when it only needs to copy the payload. The general-purpose `Extended` opcode uses a different format. Its sub-opcode determines the operands directly.

At execution time each register, integer and floating-point operand must fit inside the current function. A truncated operand raises `InvalidBytecode` at its starting program counter, even when another function follows immediately in the module.

### Slice opcodes (`CbgrExtended` 0x00–0x0A)

Slices in VBC are `FatRef` values that carry `(ptr, len, elem_size)`
metadata in the reserved field (`0 = NaN-boxed Value`, `1/2/4/8 =
raw integer stride`). The corresponding sub-ops:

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
value is a NaN-boxed small string or a heap-allocated Text. It
materialises a byte-slice FatRef with `elem_size=1`, copying the six
inline bytes of a small string into a fresh heap buffer so the
returned reference has a stable address.

Adding up primary + extended tables: 250 primary opcodes plus 863 sub-ops across 20 extended tables — **1113 in total**, counted from `pub enum Opcode` and the twenty `*SubOpcode` enums in `crates/verum_vbc/src/instruction.rs`.

The largest tables are `Tensor` (149), `Gpu` (97), `Math` (84), the
general `Extended` table (71), `Simd` (67), `Arith` (63), `Ml` (62) and
`Cbgr` (60).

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

Module bytecode supports LZ4 and Zstd compression. Loading constructs decoded
tables and bytecode; the format does not promise zero-copy deserialisation.

### Archive compatibility and field visibility

The current VBC module format is **2.64**. Since 2.25, field descriptors can
carry full declared visibility, including restrictions to a cog or module scope.
This is the inner module format; the outer `.vbca` archive container has
its own version, **1.0**.

String offset zero always identifies the empty string. Nonempty names have
distinct offsets; the module header identifies its name through
`module_name_offset`. String entries have unique, contiguous byte offsets.
Loading rejects tables with a missing empty-string entry, duplicate strings
or inconsistent offsets, rather than guessing which declaration an offset
was intended to name. Rebuild affected archives from source with the current
toolchain; changing the version header cannot repair ambiguous identities.

Modules from before VBC 2.25 decode without this declaration policy. An
absent policy remains unknown: the older coarse visibility flag cannot
reconstruct it. Passing a format compatibility check therefore does not
establish the field access policy needed by the compiler.

If the compiler reports unknown archived or declaration visibility and
asks to rebuild the declaring cog, rebuild that cog from source with the
current toolchain using [`verum cog precompile`](/docs/reference/cli-commands#verum-cog-precompile).
Rebuilding preserves the source declarations' policies in the new archive;
changing an archive's version header does not supply missing metadata.

### Callable declarations and environments

Source metadata distinguishes the callable requirement `F: fn(A) -> B`
from the exact type equation `where F = fn(A) -> B`. A callable requirement
checks whether an argument satisfies the declared call contract; it does not
replace that argument's identity with the signature. VBC 2.64 preserves this
distinction in retained function, type and implementation declarations. Older
carriers that cannot establish the distinction are rejected; unrelated,
unambiguous declarations do not require that newer source representation.
Compiler metadata caches use schema 11 and must be regenerated when their
schema does not match the consuming compiler.

Closure creation carries its declared capture types, lexical type arguments
and an explicit environment ownership contract. VBC 2.63 adds that ownership
contract to the witnessed creation instruction. A function signature alone
does not establish who owns its captures. The interpreter copies immutable
captures through the shared typed-copy transaction and retains the resulting
environment across callable copies; the final owner destroys its captures.
Missing, inconsistent or unsupported evidence is a refusal. See
[closures](/docs/language/functions#closures) for the native and mutable-capture
boundaries.

### Scoped polymorphic function types

Rank-2 type parameters have explicit lexical scope. Under a binder introducing
`N` parameters, IDs below `N` refer to local parameters; ID `N + k` refers to
parameter `k` of the enclosing scope. Nested binders apply the same rule.
Substitution preserves locally quantified parameters and shifts free parameters
when crossing a binder, so an outer type cannot capture a local one.

VBC 2.35 uses type tag `0x0C` for this representation in both module signatures
and instruction operands. The earlier rank-2 tags, `0x09` in module tables and
`0x08` in instructions, are rejected because they did not distinguish these
scopes. Changing a header cannot repair the missing distinction: rebuild the
cog and standard-library artifacts from source with the matching compiler.
Other supported legacy type encodings retain their meaning.

JSON type carriers use `ScopedRank2Function`; the old `Rank2Function` name is
rejected. Unversioned binary serde encodings cannot distinguish the two meanings
and are refused for rank-2 types. Binary tools must use the versioned VBC codec.
Source-use signature seals also use that canonical type encoding and a new
hash domain; an earlier seal cannot authorize changed scope semantics.

### Source body presence

VBC 2.24 function descriptors use flag bit 3 to record whether the source
declaration has a body. An empty block counts as a body; a forward
declaration does not. Synthetic descriptors and modules from older format
versions do not establish this fact. Readers do not infer it from nonempty
bytecode: a forward declaration can contain a generated return instruction.

Archive loading preserves this information for numeric method selection.
It identifies a declared source body, without establishing its return
storage, ownership behavior or correctness. See [numeric method dispatch](/docs/stdlib/base#method-dispatch-surface).

## Module-load trust boundary

Loading a `.vbc` module crosses a trust boundary: the bytes might
have come from this process's own compiler (trusted) or from disk,
network, or a shared cog archive (untrusted).  The runtime exposes
**two load tiers** so each call site declares its trust assumption
explicitly.

### Lenient load (trusted source)

The lenient tier does structural decode + the V-LLSI
"interpretable?" flag check, nothing else.  Use it when the
bytecode comes from the compiler that's running right now — for
example, after `verum run` builds a program in-process and hands
the freshly-emitted bytecode straight to the interpreter.  Running
the validator on bytecode whose provenance is already trusted would
just be wasted work.

### Validated load (untrusted source)

The validated tier runs four passes before the module is allowed to
execute:

1. **Structural decode** — same as the lenient tier.
2. **Content-hash verification.**  The header carries a blake3
   fingerprint over the bytes after the header.  At load time the
   runtime recomputes the fingerprint and rejects any mismatch.
   This catches single-bit tampering on the disk artifact —
   somebody edited a `.vbc` file in place and forgot to re-stamp
   the hash.  The check runs **before decompression**, since the
   hash is over the raw on-wire bytes.  For a compressed module
   that's the compressed payload, exactly what the serializer
   hashed, so tampering is caught without paying the
   decompression cost first.
3. **Dependency-hash verification.**  An independent fingerprint
   of the cog-distribution dependency graph (a blake3 over the
   concatenated dependency hashes).  Lets a build cache,
   reproducibility checker, or cog resolver compare two modules'
   dep trees in `O(8)` without walking the full dependency table.
4. **Per-instruction bytecode validation.**  Walks every
   function's bytecode and rejects:
   - Out-of-range function references in `Call` / `TailCall` /
     `CallG` / `NewClosure`.
   - **Call-arity mismatches** — every call site's argument count
     must match the target's declared parameter count.
   - Register references past the function's declared register
     file size.
   - Branch offsets (`Jmp` / `JmpIf` / `JmpNot` / `JmpCmp` /
     `Switch` / `TryBegin`) that fall outside the function's
     bytecode region, OR that land mid-instruction in another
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
line, network-loaded bytecode, IPC-shared modules.  The cost is
`O(N)` in total bytes (hash) + `O(M)` in instruction count, paid
once at load. Execution checks each operand against the active function.

### Why the architecture matters

The same architectural anti-pattern lived in three places: the
bytecode validator, the content hash, and the dependency hash.
Each was a security-critical defense implemented as a public field
or function with **zero production callers** — inert until the
load-time wiring acted on it.  The lesson: a public field carrying
a security-critical value with no code path that ACTS on the value
is a TODO regardless of how the field is named or documented.

### Encoding-layer defenses

The four-pass validated load above operates on already-decoded
bytes.  Two further defenses live one layer down — at the byte
decoder itself:

#### Full-width variable-length integers

An unsigned VBC integer uses up to ten bytes. Each of the first nine contributes seven payload bits. If a tenth byte is present, its only legal values are `0x00` and `0x01`. A larger payload would exceed 64 bits, and a continuation bit would require an eleventh byte. Nine `0xff` bytes followed by `0x01` encode `u64::MAX`. The same bytes encode `i64::MIN` when the instruction calls for a ZigZag signed integer.

The archive and interpreter enforce this width rule. Short values can still have longer encodings. For example, both `00` and `80 00` decode to zero. Systems that need a unique byte representation should use the encoder’s shortest form.

#### Hostile-size allocation guards

Several VBC interpreter dispatch handlers (`CbgrAlloc` in
`ffi_extended.rs`; `GpuAlloc`, `MallocManaged`, `GpuMemAlloc`,
`Free` in `gpu.rs`) construct an allocation `Layout` from operand
sizes carried in the bytecode.  Adversarial bytecode can request
sizes near `isize::MAX`; `Layout::from_size_align` correctly
returns an error for such sizes, but the surrounding code used to
either:

- **Panic** the interpreter via `.unwrap()` on a chained fallback
  (DoS surface), or
- **Silently downgrade** to a `Layout::new::<u8>()` 1-byte layout
  while the caller still believed they got `size` bytes — a heap
  overflow waiting to happen on the first write past byte 0, and
  on the deallocation path a `dealloc(ptr, 1-byte-layout)` for an
  `N`-byte allocation = std::alloc UB.

The fundamental fix:

- **Allocation paths** return a null pointer on layout failure
  (the standard malloc-fail contract; the caller's `Err(e) =>
  ...` arm fires).
- **Deallocation path** *leaks* the buffer on layout failure
  rather than calling `dealloc` with a wrong layout.  The
  architectural invariant (`allocated_buffers` only contains
  sizes that successfully constructed an alloc layout) makes the
  failure branch unreachable in practice; leak is the safe-by-
  default fallback for the impossible case.

The class lesson: in a trust-boundary handler, `unwrap_or(default)`
is *especially* dangerous when the default is functionally smaller
than the requested resource — it lies to callers about the
resource and produces a worse failure mode than the true error
case.

#### Archive memory-amplification bounds

A compiled `.vbca` archive on disk is a directory of module entries; the
header carries `module_count`, and each index entry declares
`name_len`, `dep_count`, and `data_size`.  Without bounds these
attacker-controlled sizes turn a 32-byte hostile header into a
terabyte allocation request — a memory-amplification denial-of-
service that brings the loader down before the file's actual
contents are even read.

[`verum cog precompile`](/docs/reference/cli-commands#verum-cog-precompile)
produces compiled `.vbca` archives.
[`verum package publish`](/docs/tooling/cog-packages#source-archive) sends
compressed source tarballs using a separate publication format.

The deserializer enforces architectural upper bounds **before
any allocation**:

- **`MAX_MODULES_PER_ARCHIVE = 65 536`** — archives exceeding this
  module count, including a header claiming `u32::MAX`, are rejected
  at the header gate.
- **`MAX_MODULE_NAME_BYTES   = 16 KB`** — module names are
  dotted paths; 16 KB is roughly 1 000 segments.
- **`MAX_DEPS_PER_MODULE     = 4 096`** — a single module
  depending on more than 4 K others is implausible.
- **`MAX_MODULE_DATA_BYTES   = 1 GB`** — single-module bytecode
  beyond 1 GB is structurally suspect and refused.

Each rejection error message names the offending field so triage
is immediate.

#### Module-table memory-amplification bounds

The per-module deserializer carries the same class of defense
one layer down: a hostile module header (loaded directly, not
through an archive) declares four `*_count` fields —
`type_table_count`, `function_table_count`, `constant_pool_count`,
`specialization_table_count` — each a u32 used to drive a
`Vec::with_capacity(count as usize)` allocation **before** the
deserializer reads a single entry.

A 64-byte hostile module header could request 500 GB-2 TB across
the four tables.  The deserializer enforces `MAX_*_ENTRIES =
1 048 576` per table, refused before any allocation.  Real-world
modules carry at most a few thousand entries in any of these
tables; 1 M is comfortably above any plausible module while
staying far below the wraparound cliff.

A typed `TableTooLarge { field, count, max }` error names the
offending field for triage.

#### Descriptor-level memory-amplification bounds

One layer further down: each type / function / specialization
descriptor carries varint-encoded counts (`type_params_count`,
`fields_count`, `variants_count`, `protocols_count`,
`methods_count`, …) that drive per-descriptor allocations.
A varint can encode `u64::MAX`, which casts to `usize::MAX` on
64-bit platforms — `with_capacity(usize::MAX)` aborts the
process in most Rust allocators.

Tight architectural bounds (per real-world descriptor surface
seen in the embedded stdlib):

- **`MAX_TYPE_PARAMS_PER_DESCRIPTOR   = 64`** — matches the
  `ast_to_type` recursion cap that already gates the front-end,
  so a type the front-end accepted will always fit.
- **`MAX_FIELDS_PER_DESCRIPTOR        = 4 096`**
- **`MAX_VARIANTS_PER_DESCRIPTOR      = 4 096`**
- **`MAX_PROTOCOLS_PER_DESCRIPTOR     = 256`**
- **`MAX_METHODS_PER_PROTOCOL_IMPL    = 4 096`**

The same recursion descends into per-type-param / per-variant /
per-type-ref counts, each of which has a tighter bound:

- **`MAX_BOUNDS_PER_TYPE_PARAM      = 64`** — protocol bounds
  on a type parameter (`fn f<T: P + Q>`).
- **`MAX_FIELDS_PER_VARIANT         = 1 024`** — per-variant
  struct fields (`Some { a, b, c }`).
- **`MAX_TYPE_REF_INSTANTIATION_ARGS = 64`** — generic
  instantiation arity (`List<Int, String, …>`).
- **`MAX_FN_TYPE_REF_PARAMS         = 256`** — function-type
  signature parameter count.
- **`MAX_FN_TYPE_REF_CONTEXTS       = 32`** — function-type
  context list (`using [Logger, Database, …]`).

Together with the outer-descriptor bounds these close every
varint-driven `Vec` / `SmallVec` allocation in the VBC
deserializer.

#### Bytecode-section bounds

The bytecode section's compressed branches read
`uncompressed_size: u32` from the on-wire header and pass it to
the decompressor, which `Vec::with_capacity`-allocates that many
bytes before reading any compressed input.  A hostile section
claiming `u32::MAX` triggered ~4 GB of allocation.  Bound:

- **`MAX_DECOMPRESSED_BYTECODE_BYTES  = 1 GB`** — real Verum
  modules are kilobytes; the embedded stdlib (every `core/*.vr`
  compiled) totals ~14 MB.

A separate reliability fix removed an arithmetic underflow
(`section_size as usize - 1`) that on a `section_size == 0`
input wrapped to `usize::MAX` and drove a multi-EB slice
attempt.  The bytecode reader now rejects zero-size sections at
entry and uses `checked_add` throughout.

### Implementation surface (Rust)

For compiler / runtime hackers: the trust boundary is exposed as
two parallel constructor families on the `verum_vbc` crate
(lenient → validated): `deserialize_module` / `deserialize_module_validated`,
`VbcArchive::load_module` / `load_module_validated`, and
`Interpreter::try_new` / `try_new_validated`.  Validation failure
surfaces as `InterpreterError::ValidationFailed { module_name,
reason }`; the `reason` carries the rendered defect list.

### Codegen-time validation

Beyond load-time validation, the codegen pipeline runs the same
structural validator against every freshly-built module before
returning it to the caller. The gate is `CodegenConfig.validate`,
defaulting to `true` so production builds always get the safety net:

| Field | Default | What it does |
|-------|---------|--------------|
| `validate` | `true` | After `build_module()` constructs the final `VbcModule` from accumulated codegen state, `finalize_module` calls `validate::validate_module(&module)` (strict mode). Validator failures surface as `CodegenError::internal` with the module name and the underlying diagnostic embedded in the message. The check is the codegen counterpart to the deserializer's load-time defenses — when codegen has a bug, the failure surfaces here at the codegen call site instead of as an interpreter panic / serializer error several layers later. |

Toggle off via `config.validate = false` only when the caller has
already validated upstream (e.g., a hot-path incremental rebuild
that re-uses a previously-validated state). The validator runs in
`O(module-size)` and is well within the codegen budget for typical
modules.

## Interpreter

The bytecode interpreter (`verum_vbc::interpreter`) dispatches via a
table split across **37 handler files** in
`interpreter/dispatch_table/handlers/`, grouped by family:

- `cbgr.rs` + `cbgr_helpers.rs` — Ref / Deref / tier checks.
- `cubical.rs` — 0xDE sub-ops (erased at AOT codegen; implemented for
  REPL / interpreter).
- `tensor.rs` + `tensor_extended.rs` — tensor opcodes (0xF0–0xF7,
  0xFC, 0xFE, 0xFF).
- `method_dispatch.rs` — protocol method resolution.
- `async_nursery.rs` — 0xA0–0xAF structured concurrency.
- `context.rs` — 0xB0–0xB7 capability / context stack.
- `meta.rs` — 0xB8–0xBB reflection / quoting.
- `gpu.rs` — 0xF8–0xFB GPU dispatch (in the interpreter, these go to
  a CPU simulator).
- …and 29 more per-family handlers for arithmetic, control flow,
  collections, strings, iterators, autodiff, exceptions, etc.

Execution state lives in `interpreter::state` — a register file, a
stack, the CBGR heap, and the context stack.

## AOT lowering

`verum_codegen::llvm::vbc_lowering` walks VBC and emits equivalent
LLVM IR. Tier-aware CBGR lowering selects between
`CbgrValidated`, `DirectLoad`, and `UncheckedLoad` strategies based
on the reference's opcode (`Ref` vs `RefChecked` vs `RefUnsafe`).
Cubical opcodes lower to identity / passthrough (proof erasure).

Array call bindings retain generic element access until physical storage is
established. LLVM lowering derives that storage from the selected executable
producer, not the declared array shape or source-body flag. Its bounded
analysis distinguishes list and packed results and refuses unsupported
parameter or control-flow cases; see
[storage of array call results](/docs/architecture/codegen#storage-of-array-call-results).

## GPU lowering

`@device(GPU)` functions route through `verum_codegen::mlir` instead
of LLVM — `TensorMatmul`, `TensorExtended::Attention`, etc. lower to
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
re-check the proof offline, or re-verify with a fresh solver run.

## Inspection

Generate a human-readable VBC dump as part of a build:

```bash
verum build --emit-vbc
```

The dump lands in `target/{debug,release}/<name>.vbc.txt` alongside
the usual artefacts. For per-phase breakdown, add `--timings`.

## See also

- **[Compilation pipeline](/docs/architecture/compilation-pipeline)**
  — VBC is emitted in Phase 5.
- **[Codegen](/docs/architecture/codegen)** — VBC → LLVM / MLIR.
- **[Runtime tiers](/docs/architecture/runtime-tiers)** — Tier 0
  interpretation vs Tier 1 AOT.
- **[CBGR internals](/docs/architecture/cbgr-internals#vbc-tier-opcodes)**
  — the 0x70–0x77 opcodes in detail.
