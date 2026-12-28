---
sidebar_position: 6
title: Codegen
description: "Verum documentation: Codegen."
---

# Code Generation

`verum_codegen` translates VBC bytecode into native machine code via
two AOT backends: **LLVM** for ahead-of-time CPU compilation (Tier 1),
and **MLIR** for the GPU path (`@device(gpu)` functions and tensor
kernels). Verum's two **production execution tiers** are the Tier 0
VBC interpreter and Tier 1 AOT-compiled native binaries. Experimental
JIT modes (`CompilationMode::Jit` via LLVM `ExecutionEngine` and
`CompilationMode::MlirJit` via MLIR `ExecutionEngine`) exist for
interactive development and hot-reload, not for shipping production
executables.

## Quick start {#quick-start}

Run a pure numeric loop that lowers identically from VBC through the Tier 0 interpreter and the Tier 1 LLVM backend:

```verum
/// Pure numeric kernel lowered identically from VBC to Tier 0 interpreter and Tier 1 LLVM IR.
fn horner(coeffs: &List<Int>, x: Int) -> Int {
    let mut acc = 0;
    for c in coeffs {
        acc = acc * x + *c;
    }
    acc
}

fn main() {
    // 2*x^2 + 3*x + 5 at x = 4 => 32 + 12 + 5 = 49
    let coeffs = [2, 3, 5];
    let y = horner(&coeffs, 4);
    assert_eq(y, 49);
    print(f"codegen horner(4) = {y}");
}
```

## LLVM backend

Located in `verum_codegen::llvm`. Organised by concern: instruction
lowering (`instruction.rs` and `instruction/`), VBC translation
(`vbc_lowering.rs`), emission-owned intrinsic bindings
(`native_intrinsic.rs`), runtime IR helpers (`runtime.rs`), FFI
trampolines (`ffi.rs`), tensor / SIMD intrinsic mapping
(`tensor_ir.rs`, `simd.rs`), platform-specific IR (`platform_ir.rs`),
syscall registry (`syscall_registry.rs`), and target-triple gating
(`target_triple.rs`).

### VBC → LLVM IR

`vbc_lowering.rs` walks VBC functions and emits LLVM IR:

- **Values** become SSA registers.
- **Control flow** maps to LLVM basic blocks + `br` / `br-cond`.
- **Function calls** map to `call` / `invoke` (the latter for
  exception-propagating contexts).
- **CBGR checks** lower to a load-compare-branch sequence against
  `header.generation` at `[ptr - 24]`, then optimised by LLVM's
  passes.
- **Cubical opcodes** lower to identity / noop (proof erasure).

### VBC intrinsic lowering and LLVM `.ll` modules

Verum enforces a strict source boundary across all execution tiers:
**zero project-authored C/C++ shims or compiled C interlayers**
implement Verum language or standard-library primitives.

- The VBC intrinsic registry (`crates/verum_vbc/src/intrinsics/`) owns
  the canonical identity of every primitive.
- The Tier 0 interpreter executes each primitive directly via its VBC
  dispatch handler.
- The Tier 1 LLVM backend lowers each VBC operation directly to target
  instructions, programmatically constructed LLVM IR, or embedded LLVM
  IR (`.ll`) intrinsic modules.
- `crates/verum_codegen/src/llvm/native_intrinsic.rs`
  (`NativeIntrinsicImplementations`) binds each canonical intrinsic
  identity to its emitted native body while enforcing exact LLVM
  function ABI matching and single-owner uniqueness.

Complex low-level runtime routines that benefit from handwritten IR
live as embedded LLVM IR modules under
`crates/verum_codegen/src/llvm/` and are linked directly into the
lowering module:

| LLVM `.ll` module | Purpose | Loader module |
|-------------------|---------|---------------|
| `context_slots.ll` | VBC runtime context slot lookup and frame bindings | `platform_ir.rs` |
| `float_math.ll` | Floating-point math intrinsics | `instruction/float_math.rs` |
| `x25519.ll` | X25519 elliptic-curve scalar arithmetic | `instruction/x25519.rs` |
| `linux_signal.ll` | Linux kernel signal-watch handler glue (direct syscalls, atomic counter) | `linux_signal.rs` |
| `static_initialization.ll` | Once-initialisation coordination for module statics | `static_initialization.rs` |
| `recording_guards.ll` | Autodiff gradient recording guards | `recording_guards.rs` |
| `dense_hessian.ll` | Dense Hessian autodiff helpers | `dense_hessian.rs` |
| `reverse_tape.ll` | Scalar reverse-mode autodiff tape recording and VJP replay | `dense_hessian.rs` |

See **[Intrinsic and ABI contracts](/docs/architecture/intrinsic-and-abi-contracts)**
for the complete intrinsic dispatch authority, returned-reference
carrier rules, and FFI byte-buffer contracts.

### Target-triple gating (cross-compilation contract)

Every per-platform decision in LLVM IR emission — syscall numbers,
`sockaddr` layout, errno function names, socket-option constants,
native futex lowering, and heap pointer plausibility floors — reads
`module.get_triple()` (the **target** triple), **never** compile-host
`#[cfg(target_os = "...")]` directives. Host `cfg` gates bind when
`verum_codegen` itself is compiled and silently miscompile cross
builds (for example, emitting Darwin `libSystem` calls into a Linux
binary or Linux `syscall` instructions into a macOS binary).

The canonical inspection API lives in
`crates/verum_codegen/src/llvm/target_triple.rs`:

- **LLVM module predicates** (read `module.get_triple()`):
  `target_is_linux`, `target_is_darwin`, `target_is_windows`,
  `target_is_freebsd`, `target_is_bsd`, `target_is_aarch64`,
  `target_is_x86_64`, `target_supports_native_futex`, and `heap_floor`.
- **Raw triple-string predicates** (for pre-module linker and driver
  configuration): `triple_str_is_linux`, `triple_str_is_darwin`,
  `triple_str_is_windows`, `triple_str_is_freebsd`, `triple_str_is_bsd`,
  and `triple_str_os_family`.

### Storage of array call results

A fixed-size result type `[T; N]` specifies its element type and length.
The returned value can use list storage or packed numeric storage,
depending on the selected producer. Both inferred and explicitly typed
call bindings preserve this distinction: the signature alone does not
select a packed load or copy the result into a contiguous buffer.

Native lowering examines the final executable body selected for the call.
It can follow supported straight-line allocations and value moves to the
returned register, distinguishing list and packed results even when two
functions have identical array signatures. Indexing, indexed assignment
and length use the same storage evidence. A declaration's source-body flag
establishes body presence, not its physical result layout.

This analysis is conservative. Unknown producers, results forwarded from
another call, mixed return paths and ambiguous ownership of the selected
body provide no storage proof. Packed or unknown array results in a function with generic element
or length access and unsupported control flow, including branches and
loops, cause native compilation to fail. A function combining a fixed-array
parameter, including a reference to one, with generic element or length
access is also refused until its argument storage is established. These
refusals report `Unproven native array storage`; they cannot be replaced
by a successful zero-result stub.

The implementation lives in
`crates/verum_vbc/src/codegen/statements.rs` and
`crates/verum_codegen/src/llvm/array_storage.rs::selected_source_returns`.
Source and decoded-bytecode controls cover inferred and explicit `Byte`,
`UInt32` and `Float` result bindings for both list and packed producers, including
indexing, mutation and length. Ordinary interpreter checks also cover
[endian conversion](/docs/stdlib/intrinsics#byte-conversion-limitations) and a
[SHA-256 known-answer input](/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests).
These results do not establish general call-boundary conversions or a deployed
AOT executable. Returning a packed array as a growable list remains a
separate [conversion with its own limits](/docs/language/types#returning-an-array-as-a-list).

### Runtime support

`runtime.rs` generates:
- CBGR helper functions (fast-path open-coded inline; slow-path
  emitted as IR helpers in the same module).
- `Heap.new(value)` uses the heap allocator. Its OS allocation helpers are
  `verum_os_alloc` and `verum_os_free`. Both are emitted
  by `platform_ir.rs` against `mmap` / `munmap` on Unix and
  `VirtualAlloc` / `VirtualFree` on Windows. These helpers implement
  the allocator's OS boundary; they do not establish the dependency
  set of the complete executable — see
  **[no-libc architecture](/docs/architecture/no-libc-architecture)**.
- Context stack primitives (push, pop, lookup).
- Panic and unwind machinery.

### FFI trampolines

`ffi.rs` emits trampolines for `extern "C"` functions:
- Argument marshalling (Verum types ↔ C types).
- Return value handling.
- Exception conversion (C errno / return codes → Verum `Result`).
- CBGR guarding of outgoing pointers (wrapped as `&unsafe T`).

### Tensor and SIMD

`tensor_ir.rs` and `simd.rs` map tensor and SIMD opcodes to LLVM IR
and platform intrinsics — SSE / AVX / AVX-512 on x86_64, NEON on
aarch64, and scalar fallbacks on other targets. Tensor ops with a
fused target form (flash attention, layer norm, RMS norm, …) stay as a
single VBC op all the way down so target intrinsics can be emitted
directly rather than reconstructed from primitive loops.

### GPU (Metal)

`metal_ir.rs` emits Metal shading-language IR for `@kernel`
functions.

### Inline assembly

`asm.rs` lowers Verum's `@asm(...)` attribute and inline assembly calls
directly to LLVM inline assembly for kernels and drivers, with target-specific
instruction templates paired with `@cfg(target_arch = ...)` and
`@llvm_only(...)`:

```verum
@inline(always)
@llvm_only(reason = "inline assembly")
@asm("mov {0}, cr0")
public unsafe fn read_cr0() -> UInt64;

fn spin_hint() {
    unsafe {
        @cfg(target_arch = "x86_64")  { @asm("pause"); }
        @cfg(target_arch = "aarch64") { @asm("yield"); }
    }
}
```

Bitfield layout is handled by `bitfield.rs` for memory-mapped I/O,
paired with `mmio.rs` and `interrupt.rs`.

## MLIR backend

Located in `verum_codegen::mlir`. It handles the GPU path
(`@device(gpu)` functions and tensor kernels). The LLVM backend
handles CPU AOT; MLIR owns the GPU target family.

In production AOT builds (`verum build`), MLIR runs strictly ahead of
time — GPU kernels are compiled to their target IR (PTX, HSACO,
SPIR-V, or Metal AIR) and embedded into the final executable. The
runtime looks a kernel up by ID and launches it without invoking MLIR.

### Dialect stack

VBC lowers progressively through a fixed ladder of dialects:

```mermaid
flowchart TD
    VBC[["VBC TensorExtended / GPU opcodes"]]
    VT["verum.tensor<br/><i>custom · preserves Verum semantics</i>"]
    LINALG["linalg<br/><i>matmul · conv · reduce · ...</i>"]
    GPU[gpu]
    VEC[vector]
    SCF[scf]
    ARITH["arith / memref"]
    NVVM["nvvm<br/><i>PTX</i>"]
    ROCDL["rocdl<br/><i>HSACO</i>"]
    SPIRV["spirv<br/><i>SPIR-V</i>"]
    AIR["air<br/><i>Metal</i>"]

    VBC --> VT --> LINALG
    LINALG --> GPU
    LINALG --> VEC
    LINALG --> SCF
    LINALG --> ARITH
    GPU --> NVVM
    VEC --> ROCDL
    SCF --> SPIRV
    ARITH --> AIR
```

Passes in `passes/` drive each lowering step. Standard dialects
(`arith`, `cf`, `math`, `memref`) handle the plumbing; `verum.tensor`
keeps high-level shape information alive long enough for fusion
passes to run before dropping to `linalg`.

### VBC → dialect mapping (selected)

All tensor operations flow through primary opcode `TensorExtended`
(`0xFC`), dispatching on a second-byte `TensorSubOpcode` defined in
`crates/verum_vbc/src/instruction.rs`. Overflow operations in
`TensorExtSubOpcode` use the reserved escape byte
`TENSOR_EXT_ESCAPE_SUB_OP = 0xFF` in a length-prefixed envelope
(`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`, shown
below by opcode prefix `0xFC 0xFF <ext_sub_op>`):

| VBC sub-opcode (`TensorExtended`, `0xFC`) | Encoding | `verum.tensor` / MLIR op | Target lowering |
|-------------------------------------------|----------|--------------------------|-----------------|
| `TensorSubOpcode::MatmulFromArgs` | `0xFC 0x15` | `linalg.matmul` | `nvvm.mma` / `gpu.wmma` |
| `TensorSubOpcode::Conv` | `0xFC 0xF5` | `linalg.conv_2d_nhwc` | implicit GEMM |
| `TensorSubOpcode::BatchMatmul` | `0xFC 0xF6` | `linalg.batch_matmul` | batched MMA / WMMA |
| `TensorSubOpcode::Einsum` | `0xFC 0xF7` | `linalg.generic` | target-specific contraction |
| `TensorSubOpcode::Softmax` | `0xFC 0xFD` | `scf.for` + `arith` | online softmax |
| `TensorSubOpcode::LayerNorm` | `0xFC 0xFE` | custom | fused kernel |
| `TensorSubOpcode::BatchNorm` | `0xFC 0xB9` | custom | fused kernel |
| `TensorExtSubOpcode::RmsNorm` | `0xFC 0xFF 0x00` | custom | fused kernel |
| `TensorExtSubOpcode::FlashAttention` | `0xFC 0xFF 0x01` | `verum.tensor.flash_attention` | vendor intrinsic |

Flash attention (`TensorExtSubOpcode::FlashAttention`, `0xFC 0xFF 0x01`)
stays a single `verum.tensor.flash_attention` op all the way to the
target — the lowering emits vendor intrinsics directly rather than
reconstructing the pattern from `linalg`.

### GPU targets

Four backends share the MLIR pipeline. The canonical mapping is
the `GpuTarget` enum in
`crates/verum_codegen/src/mlir/vbc_lowering.rs` — every row below
is a direct projection of that enum's `target_triple()` /
`dialect()` / `memory_space()` accessors:

| Target | MLIR target triple        | Primary dialect | memref memory space |
|--------|---------------------------|-----------------|:-------------------:|
| CUDA (NVIDIA)               | `nvptx64-nvidia-cuda`     | `nvvm`          | 1 (device global)   |
| ROCm (AMD)                  | `amdgpu-amd-amdhsa`       | `rocdl`         | 1 (device global)   |
| Vulkan                      | `spirv64-unknown-vulkan`  | `spirv`         | 0 (host-shared)     |
| Metal (Apple)               | `air64-apple-macos`       | `metal`         | 0 (host-shared)     |

Two natural partitions on the `GpuTarget` surface:

* **Device-global memory** (`memory_space == 1`): CUDA + ROCm.
  These targets carry a separate device address space; memref
  attributes pin allocations into device global memory.
* **Host-shared memory** (`memory_space == 0`): Vulkan + Metal.
  Address-space 0 is the default; the host-shared model lets
  CPU and GPU access the same allocation without an explicit
  copy. A wrong classification on this axis silently miscompiles
  memref attributes — pinned by the
  `meta_pin_gpu_target_round_trip_unique_and_classification` test in
  `crates/verum_codegen/src/mlir/vbc_lowering.rs`.

Matmul tile sizes are selected during MLIR GPU lowering based on
detected device capability rather than declared statically per target —
the numbers vary with CUDA SM version, ROCm CDNA variant, Vulkan driver,
and Metal GPU family, and are not enumerable as a single-row-per-target
table.

### AOT compilation

`aot/` runs the full pass pipeline and emits an object file linked
alongside the LLVM-produced host code. Every GPU kernel in a Verum
production binary is produced this way — during `verum build`, never
at runtime. The output is a target-specific binary (PTX, HSACO,
SPIR-V, or Metal AIR) embedded into the executable and loaded by the
runtime on first kernel launch.

### Caching

Compiled kernel binaries are cached keyed by
`(vbc_fingerprint, target, opt_level)` so an incremental rebuild
touches only the kernels whose VBC actually changed. First-build
kernel compilation cost is paid once per edit, not per program run.

### Why JIT is not a production execution tier

Verum's two **production** execution tiers are the Tier 0 VBC
interpreter and the Tier 1 AOT-compiled native binary. Experimental
JIT modes exist in the compiler — `CompilationMode::Jit`
(`verum_compiler::pipeline::llvm_lowering::execute_llvm_jit`) using
LLVM's `ExecutionEngine`, and `CompilationMode::MlirJit`
(`crates/verum_codegen/src/mlir/jit/`) using MLIR's `ExecutionEngine`
— intended for interactive hot-reload and incremental development,
*not* for shipping production code.

The reasoning for keeping JIT off the production tier list:

* The Tier 0 interpreter already starts in milliseconds and handles
  the full VBC instruction set (including cubical, HoTT, and autodiff
  opcodes).
* The Tier 1 AOT path produces native code with full LLVM optimisation
  and zero warm-up latency.
* Promoting JIT to a third production tier would expand the backend
  verification matrix (interpreter × JIT × AOT, each with its own
  CBGR-tier lowerings) without serving a production workload that the
  existing two tiers do not already cover.

The experimental JIT entry points are reachable only when explicitly
selecting `CompilationMode::Jit` or `CompilationMode::MlirJit`; the
canonical `verum run` and `verum build` flows route through the
Tier 0 interpreter and Tier 1 AOT backend respectively.

### GPU binaries

`crates/verum_codegen/src/mlir/gpu_binary.rs` provides MLIR inspection and
verification utilities (`GpuBinary`, `gpu_binaries`, `outlined_modules`,
`verify_emission`) over `gpu.binary` and `#gpu.object` attributes emitted
by the GPU lowering pipeline, checking outlined device modules before
native linking.

## Autodiff lowering

Automatic differentiation has separate compiler and interpreter paths.
The compiler's [`@differentiable` phase](/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation)
builds derivative declarations from source AST. Scalar interpreter
recording is implemented in
[`autodiff_record.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/autodiff_record.rs),
where executed arithmetic contributes operations to a gradient tape.

Selected numeric source methods use ordinary interpreter calls, preserving
gradient connections for the [supported scalar receiver and argument paths](/docs/stdlib/math#scalar-gradients-in-the-interpreter).
This is separate from MLIR GPU lowering. CPU AOT, tensor gradients and GPU
kernel differentiation require their own validation; the scalar interpreter
controls do not establish fusion or native gradient support.

## Linking

`link.rs` drives the in-tree LLD wrapper (`verum_llvm_sys::lld`) and
defines the **no-libc** linking configuration for each platform.
The required generated AOT runtime boundaries are:

- **Linux**: `lld` (ELF flavour). No libc, no libm, no libpthread —
  runtime operations must use direct syscalls.
- **macOS**: `lld` (Mach-O flavour) linking only `libSystem.B.dylib`,
  Apple's supported system boundary.
- **Windows**: `lld-link` linking only `ntdll.dll` + `kernel32.dll`
  — no MSVC CRT, no UCRT.
- **FreeBSD**: `lld` (ELF flavour) with direct syscalls.
- **Cross-compilation**: every per-platform codegen decision reads the
  **target** triple via `target_triple.rs`, never the host's
  `#[cfg(target_os)]` — see
  [no-libc architecture](/docs/architecture/no-libc-architecture) for
  what that guarantees and what is still open. `verum` does **not**
  bundle sysroots or cross-linkers; the final link needs the target's
  own toolchain, installed separately.

The compiler-driver fallback does not yet enable the full no-libc
configuration by default. Some generated runtime operations also retain
libc calls. Audit the final AOT executable; the presence of `NoLibcConfig`
is not proof that every link conforms. The host CLI/interpreter may use
libc under their separate clean-target compatibility requirement.

LTO options:
- `thin` (default): fast, good inlining.
- `full`: slower, maximum cross-module optimisation.

See **[no-libc architecture](/docs/architecture/no-libc-architecture)**
for the full ruleset and the per-platform link-audit procedure
(`readelf` / `otool` / `dumpbin`).

## Debug information

- **DWARF** on Linux / macOS.
- **PDB** on Windows.
- Source-level debugging: variables, types, expressions.
- **CBGR header awareness**: debuggers can pretty-print generation and
  epoch.

## Artefact layout

```
target/
├── debug/
│   └── <name>         (compiled native executable)
├── release/
│   └── <name>         (optimised native executable)
└── cog-vbca/
    └── <name>.vbca    (precompiled cog archive from `verum cog precompile`)
```

Textual VBC disassembly (`<input>.vbc.txt`) is opt-in via
`verum build --emit-vbc` rather than emitted unconditionally on every
build. Precompiled cog archives (`.vbca`) bundle VBC bytecode and
metadata for reuse across modules.

## See also

- **[Intrinsic and ABI contracts](/docs/architecture/intrinsic-and-abi-contracts)**
  — VBC intrinsic dispatch authority, zero-C-shim lowering, and ABI
  contracts.
- **[VBC bytecode](/docs/architecture/vbc-bytecode)** — the input to
  codegen.
- **[Runtime tiers](/docs/architecture/runtime-tiers)** — when each
  backend runs.
- **[No-libc architecture](/docs/architecture/no-libc-architecture)** —
  AOT OS boundaries and link auditing.
- **[Language → FFI](/docs/language/ffi)** — user-facing FFI boundary.
