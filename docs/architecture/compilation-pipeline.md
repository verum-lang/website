---
sidebar_position: 2
title: Compilation Pipeline
description: End-to-end phases of Verum's VBC-first compiler — direct-to-AST parsing, meta registration, verification, semantic analysis, VBC lowering, monomorphization, execution, and linking.
---

# Compilation Pipeline

The compiler has a **VBC-first architecture**: every program lowers
to VBC bytecode, and VBC is either interpreted (Tier 0) or compiled
to native code via LLVM (Tier 1). Orchestration lives in
`verum_compiler::pipeline::CompilationPipeline`.

## Quick start {#quick-start}

Compile and execute a single-file module with a refinement type so every pipeline stage — parse, resolve, type-check, verify, VBC lower, and execute — runs end to end:

```verum
/// Single-file target exercising all compiler phases: lex, parse, resolve, typecheck, verify, lower, execute.
type NonZero is Int{!= 0};

fn checked_div(a: Int, b: NonZero) -> Int {
    a / b
}

fn main() {
    let q = checked_div(84, 2);
    assert_eq(q, 42);
    print(f"compilation-pipeline ok: 84 / 2 = {q}");
}
```

## Debugging by phase {#debugging-by-phase}

| Failure symptom | Pipeline phase | Owning crate | Diagnostic command / flag |
|---|---|---|---|
| Syntax / unexpected token / reserved word (`E071`) | Phase 1 (Lex & Parse) | `verum_lexer`, `verum_fast_parser` | `verum check --parse-only` |
| Unknown `@macro`, meta evaluation, or tagged literal | Phases 2–3 (Meta) | `verum_compiler::meta` | `verum check` + `CompileDiag` |
| Refinement / `requires` / `ensures` failure (`E500`) | Phase 3a (Verification) | `verum_verification`, `verum_smt` | `verum verify --dump-smt <DIR>` / `--profile-obligation` |
| Type mismatch (`E400`), protocol (`E405`), or borrow (`E312`) | Phase 4 (Semantic) | `verum_types`, `verum_cbgr` | `verum check` / `verum explain E####` |
| `&checked T` escape error (`E310`) or unexpected CBGR check | Phase 4 (CBGR escape) | `verum_cbgr` | `verum analyze --escape` |
| Undefined context (`E605`) or `Send`/`Sync` rejection | Phases 4b–4c | `verum_types` | `verum check` |
| VBC lowering / interpreter trap or AOT LLVM codegen | Phases 5–7 (Backend) | `verum_vbc`, `verum_codegen` | `verum run --interp` vs `verum build --timings` |

## High-level shape

```mermaid
flowchart TD
    SRC[["Source (.vr)"]]

    subgraph FE["FRONTEND · phases 0–4"]
        direction TB
        F0["0 · stdlib preparation<br/><i>embedded VBC, cached across builds</i>"]
        F1["1 · lexing → parsing<br/><i>verum_fast_parser</i>"]
        F2["2 · meta registry + AST registration"]
        F29["2.9 · safety gate<br/><i>[safety] unsafe/ffi/capability</i>"]
        F3["3 · macro expansion + literal processing"]
        F3A["3a · contract verification (SMT)"]
        F3B["3b · safety gate re-check"]
        F4["4 · semantic analysis<br/><i>type inference · CBGR</i>"]
        F4A["4a · autodiff compilation"]
        F4B["4b · context-system validation"]
        F4C["4c · Send/Sync validation"]
        F4D["4d · dependency analysis"]
        F4E["4e · FFI boundary validation"]
        F0 --> F1 --> F2 --> F29 --> F3 --> F3A --> F3B --> F4 --> F4A --> F4B --> F4C --> F4D --> F4E
    end

    subgraph BE["VBC BACKEND · phases 5–7"]
        direction TB
        B5["5 · VBC code generation<br/><i>verum_vbc::codegen</i>"]
        B6["6 · VBC monomorphization"]
        B7{{"7 · execution (two modes)"}}
        B7A["Interpreter<br/><i>verum_vbc::interpreter</i>"]
        B7B["AOT<br/><i>VBC → LLVM IR → native<br/>VBC → MLIR → GPU</i>"]
        B75["7.5 · final linking (AOT only)"]
        B5 --> B6 --> B7
        B7 --> B7A
        B7 --> B7B
        B7B --> B75
    end

    OUT[["Executable (AOT) / interpreted result"]]

    SRC --> FE
    FE -- "TypedAST" --> BE
    BE --> OUT
```

## Phase map

| # | Phase | Parallel? | Key files |
|---|---|---|---|
| 0   | Stdlib preparation                     | once per build         | `phases/phase0_stdlib.rs` |
| 1   | Lexical & parsing                      | per-file               | `verum_lexer`, `verum_fast_parser` |
| 2   | Meta registry & AST registration       | sequential             | `phases/meta_registry_phase.rs` |
| 2.9 | Safety gate                            | per-module             | `phases/safety_gate.rs` — rejects `unsafe` / `@ffi` based on `[safety]` config |
| 3   | Macro expansion & literal processing   | sequential             | `phases/macro_expansion.rs` |
| 3a  | Contract verification (SMT)            | per-obligation         | `phases/contract_verification.rs` (+ `contract_verification_diagnostics.rs`) |
| 3b  | Safety gate re-check                   | per-module             | Same gate as 2.9, re-run inside `phase_type_check` for defense in depth |
| 4   | Semantic analysis (types + CBGR)       | per-module             | `verum_types::infer`, `phases/semantic_analysis.rs` |
| 4 (ATS-V) | Architectural type checking      | per-module             | `pipeline/ats_v_phase.rs` (`CompilationPipeline::phase_ats_v`) — checks `@arch_module(...)` declarations via `verum_kernel::arch_phase` |
| 4a  | Autodiff compilation                   | per `@differentiable`  | `phases/autodiff_compilation.rs` |
| 4b  | Context-system validation              | per-function           | `phases/context_validation.rs` — gated by `[context].enabled` |
| 4c  | Send/Sync validation                   | per-module             | `phases/send_sync_validation.rs` |
| 4d  | Dependency analysis                    | per-module             | `phases/dependency_analysis.rs` — target-profile enforcement (`no_std` / `no_alloc`) |
| 4e  | FFI boundary validation                | per-module             | `phases/ffi_boundary.rs` — gated by `[safety].ffi` |
| 4f  | Entry-point detection                  | once per build         | `phases/entry_detection.rs` — picks `fn main` or the script wrapper |
| 4g  | Verified-contract registration         | once per build         | `phases/verified_contract.rs` (+ `phases/proof_verification.rs` / `proof_erasure.rs` for the proof side) |
| 4h  | Bridge-discharge check                 | per-bridge             | `phases/bridge_discharge_check.rs` — discharges Diakrisis IOU axioms |
| 5   | VBC code generation                    | per-function           | `phases/vbc_codegen.rs`, `verum_vbc::codegen` |
| 5a  | CFG construction                       | per-function           | `phases/cfg_constructor.rs` (verification track only) |
| 5b  | Delegate expansion                     | per-function           | `phases/delegate_expansion.rs` (compilation track) |
| 6   | VBC monomorphization                   | per-specialisation     | `phases/vbc_mono.rs` |
| 6a  | Optimisation (verification track)      | per-function           | `phases/optimization.rs` over `phases/mir_lowering.rs` MIR — bounds-elim / CBGR-elim / SMT-VC obligations live here, NOT on the main path |
| 6b  | Verification phase                     | per-obligation         | `phases/verification_phase.rs` — drives gradual-verification gradient + capability-router dispatch |
| 7   | Execution — Tier 0 (interpret)         | per-target             | `CompilationPipeline::phase_interpret` (`pipeline/interpreter.rs`) |
| 7   | Execution — Tier 1 (AOT)               | per-target             | `CompilationPipeline::run_native_compilation` (`pipeline/interpreter.rs`), `phases/codegen_tiers.rs` |
| 7.5 | Final linking                          | sequential             | `phases/linking.rs` + embedded LLD |

:::note{title="MIR is *not* in the main pipeline"}
The compiler contains MIR infrastructure, but it is only used by the
**verification** and **advanced optimisation** subsystems (SMT
obligation generation, refinement-aware bounds elimination). The main
compilation path goes **TypedAST → VBC → execution**, never through
MIR.
:::

## Phase 0 — Stdlib preparation

Normal compilation uses embedded standard-library metadata for type
checking and a precompiled VBC archive for code generation. Complete
archive-based module registries can be reused within the compiler process;
a registry restricted to one import closure is not cached as a complete one.

An explicitly selected standard-library source tree is parsed and registered
in the current compilation session, preserving its source-file identities.
`verum check` loads standard-library declarations and checks types without
generating or executing VBC.

## Phase 1 — Lexical & parsing

- Tokenisation via `verum_lexer` (native zero-dependency hand-written scanner with O(1) bounded stack frames).
- Predictive recursive-descent parsing via `verum_fast_parser` directly into
  the compiler AST (`verum_ast::Module`).
- Entry-point discovery (`main`, `@test`, `@bench`).

File-level parsing parallelises across cores.

:::note{title="Compile-path AST vs IDE lossless syntax tree"}
`verum_fast_parser` parses directly to the compiler AST and does **not** build
a lossless red-green syntax tree. Lossless, incremental red-green trees
(`verum_parser` / `verum_syntax`, via `LosslessParser` and
`IncrementalDocument`) are IDE/LSP-only (`verum_lsp`) and are not part of the
compilation pipeline.
:::

## Phase 2 — Meta registry & AST registration

Registers every `@derive`, tagged-literal handler, `@verify`
attribute, and user-defined `meta fn` into a global `MetaRegistry`.
This makes Phase 3 order-independent — a macro can refer to a type
defined later in the same file.

Built-in expression-position `@name(...)` meta-functions are validated against
the single authoritative `verum_ast::meta_fn` registry, which records each
name's arity, per-position argument expectation, and implementation status.
The parser (`verum_fast_parser`), type checker (`verum_types`), and VBC code
generator (`verum_vbc`) all consult this same table; declaration attributes
are validated separately. A reserved meta-function whose status is
`Unimplemented` is refused at the call site rather than typed or silently
lowered.

## Phase 3 — Macro expansion & literal processing

- Procedural macros (`@derive`, `meta fn` / `meta name(...)`,
  `@derive_macro`, `@tagged_literal`, and `@interpolation_handler`).
- Tagged-literal parsing (`json#`, `sh#`, `sql#`, `rx#`, `url#`, …). On the
  default CLI pipeline, `json#` and `sh#` receive parse-time structural checks
  and `sh#` lowers with automatic shell-argument escaping; other tags require
  explicit compile-time handlers or library-level parsers rather than
  automatic pipeline rejection (see **[tagged literals](/docs/language/tagged-literals)**).
- `quote` / splice / `lift` hygiene enforcement (see
  **[metaprogramming](/docs/language/meta/quote-and-hygiene)**).

Contract literals (`contract#"..."`) are parsed here and verified in
Phase 3a.

## Phase 3a — Contract verification

```
contract#"""ensures result >= 0"""  →  SMT-LIB obligation  →  solver  →  verified
```

- Collects contract obligations from `contract#` literals.
- Translates to SMT-LIB via `verum_smt::expr_to_smtlib`.
- Dispatches to a single solver or the portfolio executor per the
  function's `@verify(...)` mode.
- Fails the build with a counter-example on violation.

This runs between Phase 3 and Phase 4 because a contract's proof may
reference reflected predicates registered in Phase 2 but must be
discharged before the type checker sees the annotated function.

## Phase 4 — Semantic analysis

Standard-library admission and the common compiler API share an ordered
source-checking worker runner. The complete declaration graph is registered
before checking begins. Each source owner receives its own inference and
solver state; workers share the declaration graph, not inferred bindings.
Independent module failures are collected in source order, including when
checking uses several workers.

Embedding callers configure `CommonPipelineConfig.source_threads` with a
nonzero worker limit. Its default is one, allowing a host application to
coordinate concurrent compilation requests. Standard-library production uses
`verum stdlib precompile --threads N`. These controls parallelize source
checking; VBC lowering and archive publication remain sequential. Worker
traces retain the caller's tracing subscriber and name the source module.

- **Bidirectional inference** (`verum_types::infer`).
- **Refinement types** — narrowed by flow analysis where possible;
  unresolved predicates become SMT obligations at this phase. The
  `DependentVerifier` runs here, as a sub-step of semantic analysis,
  not as a later phase of its own.
- **Context clauses** — `using [...]` resolved; capability subtyping
  checked.
- **CBGR analysis** — every `&T` receives a tier annotation
  (managed / checked / unsafe) through the multi-module
  reference-analysis suite documented in
  **[cbgr internals](/docs/architecture/cbgr-internals#compile-time-analysis-suite)**.
- **Cubical bridge** — `Type.Eq` values translated via
  `verum_types::cubical_bridge` to cubical terms before unification.

Verification results that feed later phases are produced here as
the **Phase 4 refinement / DependentVerifier sub-step**, which
together with the Phase 3a contract sub-step covers everything
the SMT layer is asked to discharge. See
**[verification pipeline](/docs/architecture/verification-pipeline)**
for the solver-side internals.

## Phase 4a — Autodiff compilation

The [autodiff phase](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/autodiff_compilation.rs)
reads source AST modules, builds computation graphs for supported
`@differentiable` functions and emits derivative functions as AST declarations.
This compiler transformation is separate from the interpreter's runtime
recording of scalar arithmetic and from MLIR GPU lowering.

See [automatic differentiation](/docs/stdlib/math#layer-6-automatic-differentiation)
for the API and [scalar interpreter gradients](/docs/stdlib/math#scalar-gradients-in-the-interpreter)
for the bounded call behavior. An interpreter gradient result does not
validate generated derivative companions or native differentiation.

## Phase 4b — Context-system validation

Validates that every `using [...]` clause has a matching `provide`
on every call path, enforces capability attenuation, and rejects
forbidden runtime contexts declared via `!Context` negative constraints
(such as `!Network` or `!Database`; compile-time purity is checked
separately via `pure fn` computational properties).

Also runs Send/Sync enforcement for values crossing `spawn`.

`extern "C"` / `ffi { ... }` contracts are validated here — boundary
contracts (`memory_effects`, `errors_via`, `@ownership`) must be
consistent with the declared signature.

Phases 4a and 4b run in parallel after Phase 4's core type checking.

## Phase 5 — VBC code generation

`phases/vbc_codegen.rs` lowers TypedAST to VBC bytecode function by
function. Every function in the program — stdlib included — ends up
as VBC.

- **Opcodes**: the VBC instruction set (see [vbc bytecode](/docs/architecture/vbc-bytecode)).
- **CBGR opcodes**: Tier-aware lowering emits `Ref` / `RefMut` for
  Tier 0 references, `RefChecked` for Tier 1 (compiler-proven safe),
  and `RefUnsafe` for Tier 2.
- **Cubical erasure**: path, transport, and univalence terms lower
  to identity / no-op (proof erasure is enabled by default via
  `[codegen] proof_erasure = true`).

## Phase 6 — VBC monomorphization

Generic functions specialise per concrete argument types. Duplicate
instantiations dedupe via structural hashing, and the
monomorphisation cache (`[codegen] monomorphization_cache = true`)
reuses specialisations across incremental builds.

## Phase 7 — Execution (two-tier model)

### Tier 0 — interpretation

`phase_interpret` runs the VBC directly with full safety checks.
Used by single-file `verum run app.vr`, `verum run --interp`,
`verum test --interp`, `verum bench --interp`, `@property` tests by
default, Studio execution, and `meta fn` evaluation inside Phases 2–4.

### Tier 1 — AOT

`run_native_compilation` lowers VBC → LLVM IR via
`verum_codegen::llvm::VbcToLlvmLowering`, runs LLVM's optimisation
pipeline, emits object files, and hands off to **Phase 7.5 linking**
below. Triggered by `verum build`, `verum run --aot`, default `verum test`
and `verum bench` runs, or `[codegen] tier = "aot"` in `Verum.toml` (the
default for project execution; set `[codegen] tier = "interpret"` or pass
`--interp` to run a project through the interpreter; explicit CLI flags
override manifest settings).

:::note{title="Worker fence before LLVM"}
LLVM initialises its back-end pass registry lazily via
function-local statics. To keep that initialisation race-free
across the parallel phase pool, the pipeline initialises the
target on the main thread before any worker is spawned, then
issues a fan-out / fan-in barrier just before codegen so every
worker has finished its prior phase by the time LLVM is touched.
This keeps repeated AOT builds deterministic on every supported
host.
:::

### Dual-path: GPU via MLIR

Functions annotated `@device(GPU)` (or auto-selected when tensor
ops exceed a cost threshold) go through
`verum_codegen::mlir::VbcToMlirGpuLowering` instead: VBC →
`verum.tensor` → `linalg` → `gpu` → PTX / HSACO / SPIR-V / Metal.
**MLIR is only used for GPU** — CPU code always goes through LLVM.

## Phase 7.5 — Final linking (AOT only)

Verum includes **embedded LLD** and also has compiler-driver link paths.
The final dependencies depend on the selected path and target inputs.

- **AOT no-libc contract**: emitted runtime intrinsics must use direct syscalls
  on Linux/FreeBSD, libSystem on macOS, and kernel32/ntdll on Windows,
  without glibc, musl or a Windows CRT. Current runtime and linker
  paths do not all satisfy this requirement; audit the actual output.
  See **[no-libc architecture](/docs/architecture/no-libc-architecture)**.
- **LLD flavours**: ELF (Linux, FreeBSD), Mach-O (macOS), COFF
  (Windows).
- **LTO**: thin by default (configurable in `[linker]` / `[lto]`).
- **Targets**: x86_64, aarch64, riscv64, wasm32, plus embedded
  profiles such as `thumbv7em` and `riscv32imac`.

## Parallelisation strategy

| Phase  | Work                         | Granularity                          |
|--------|------------------------------|--------------------------------------|
| 0      | stdlib                       | once per build                       |
| 1      | parse                        | per-file                             |
| 2      | meta registry                | sequential                           |
| 3      | expand                       | sequential                           |
| 3a     | contract verify              | per-obligation (SMT pool)            |
| 4      | semantic + CBGR              | per-module                           |
| 4a     | autodiff                     | per `@differentiable` function       |
| 4b     | context / ffi / Send-Sync    | per-function                         |
| 5      | VBC codegen                  | per-function                         |
| 6      | monomorphization             | per-specialisation                   |
| 7      | execute (interp or AOT)      | per-target                           |
| 7.5    | link                         | sequential (LTO needs whole program) |

```mermaid
flowchart TD
    P0["Phase 0 · stdlib<br/><i>once</i>"]
    P1["Phase 1 · parse<br/><i>per-file</i>"]
    P2["Phase 2 · meta registry<br/><i>sequential</i>"]
    P3["Phase 3 · expand<br/><i>sequential</i>"]
    P3A["Phase 3a · contract verify<br/><i>per-obligation, SMT pool</i>"]
    P4["Phase 4 · semantic + CBGR<br/><i>per-module</i>"]
    P4A["4a · autodiff"]
    P4B["4b · context / ffi / Send-Sync"]
    P5["Phase 5 · VBC codegen<br/><i>per-function</i>"]
    P6["Phase 6 · monomorphization<br/><i>per-specialisation</i>"]
    P7["Phase 7 · execute<br/><i>per-target</i>"]
    P75["Phase 7.5 · link<br/><i>sequential, whole-program</i>"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A
    P4 --> P4B
    P4A --> P5
    P4B --> P5
    P5 --> P6 --> P7 --> P75
```

## Incremental compilation

See **[incremental compilation](/docs/architecture/incremental-compilation)**
for the cache boundaries, invalidation keys, and inspection commands. Each
stage uses its own cache directory and validity check rather than a single
unified cache:

- **Script bytecode cache** (`~/.verum/script-cache/`, managed by
  `verum cache`): keyed by compiler binary content digest, source bytes,
  dependency closure, compilation flags, and bytecode schema.
- **Native AOT object cache** (`target/aot-object-cache/`): keyed by
  compiler binary content digest, source content, standard-library
  inputs, target, and lowering configuration; bypassed for merged
  multi-module projects, LTO, or live IR emission.
- **SMT verification cache** (`.verum/verify-cache`, plus
  `target/.verum_cache/closure-hashes/` for `--closure-cache`): keyed by
  canonical SMT-LIB obligation fingerprint and solver version tuple.
- **Project-local stdlib cache** (`target/.verum-cache/core/`): caches
  local standard-library metadata when building against source-tree
  stdlib inputs; normal builds embed the precompiled archive.
- **Linter digest cache** (`target/lint-cache/`): keyed by `LintConfig`
  and compiler version hash plus per-file source path and bytes.

## Pipeline diagnostics

Illustrative `verum build --timings` output format:

```bash
$ verum build --timings
phase 0   (stdlib)              0.20s  (cache hit)
phase 1   (parse)               0.25s
phase 2   (meta registry)       0.02s
phase 3   (expand)              0.14s
phase 3a  (contracts)           0.09s  (12 obligations, formal)
phase 4   (semantic + cbgr)     0.61s
phase 4a  (autodiff)            0.04s
phase 4b  (context/ffi)         0.02s
phase 5   (vbc codegen)         0.53s
phase 6   (monomorphization)    0.18s
phase 7   (aot: vbc → llvm)     2.11s
phase 7.5 (link)                0.32s
total                           4.51s
```

### Cold start — the part that is not your program

The per-phase numbers above are what *your code* costs. Separately from
them, every invocation pays a fixed amount to make the standard library
available: the compiler ships a precompiled bytecode archive with its
typecheck metadata and its call-graph index, and those are loaded before
your source is looked at.

This floor is why a four-line program does not compile in four lines'
worth of time, and why a throughput figure (LOC/second on a large module)
and a small program's wall-clock are two different measurements. Quote
both, and measure them separately: throughput on a large input, cold
start on an empty `main`.

What moves the floor, in the order that matters:

* **What your program names.** The loader walks the call graph from the
  names your module references and decodes only the archive entries it
  reaches. A program that touches nothing loads a handful of entries; one
  that constructs a `List` loads more; `mount core.*` loads a great deal
  (see [modules](/docs/language/modules)).
* **The call-graph index is precomputed** at build time and read as
  bytes, so it is not rebuilt per invocation.
* **Typecheck metadata is decoded on first use**, not per file.

If you are chasing a slow build, separate the two before optimising:
compile an empty `main` to see the floor, then your real module. If the
empty one is most of the time, the fix is not in your code.

### Breadcrumbs on failure

Every phase pushes an RAII breadcrumb (`verum_error::breadcrumb`) so
that if the pipeline panics or crashes with a fatal signal, the
emitted report at `~/.verum/crashes/` names the last phase that was
running and its per-phase context (file being compiled, module name,
etc.). See **[Tooling → Crash diagnostics](/docs/tooling/diagnostics)**
for the report layout and the `verum diagnose` workflow.

## See also

- **[Verification pipeline](/docs/architecture/verification-pipeline)**
  — the Phase 3a / Phase 4 SMT internals.
- **[Incremental compilation](/docs/architecture/incremental-compilation)**
  — fingerprinting, cache strategy, performance.
- **[Execution environment (θ+)](/docs/architecture/execution-environment)**
  — how memory / capabilities / recovery / concurrency unify at runtime.
- **[VBC bytecode](/docs/architecture/vbc-bytecode)** — Phase 5 output.
- **[Runtime tiers](/docs/architecture/runtime-tiers)** — the Tier 0 /
  Tier 1 model Phase 7 executes into.
- **[Codegen](/docs/architecture/codegen)** — the LLVM / MLIR detail
  behind Phase 7 AOT.
