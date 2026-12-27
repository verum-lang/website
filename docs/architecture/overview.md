---
sidebar_position: 1
title: Architecture Overview
description: The layered architecture of the Verum compiler — VBC-first, capability-routed SMT, and the two senses of "tier" kept apart.
---

# Architecture Overview

Verum is a **VBC-first** compiler: every program lowers to Verum
Bytecode, and VBC executes through **two production execution tiers** —
the **Tier 0 VBC interpreter** or **Tier 1 LLVM AOT native code**. A
companion **MLIR AOT** path compiles `@device(gpu)` kernels ahead of
time into GPU binaries embedded in the final executable. Experimental
JIT entry points (`execute_llvm_jit` and `run_mlir_jit` in
`verum_compiler::pipeline`, gated behind `CompilationMode::Jit` and
`CompilationMode::MlirJit`) exist for interactive development and
hot-reload, but JIT is not a production execution tier.

**"Tier" means two different things in this codebase, and mixing them
up is the most common misreading of this page.** Execution tiers are
Tier 0 (VBC interpreter) and Tier 1 (LLVM AOT native compiler). CBGR
tiers are the three reference kinds — `&T` (checked at run time),
`&checked T` and `&unsafe T` (zero dereference-check overhead under
AOT) — and they are what `CbgrTier::Tier0/1/2` in `verum_vbc` names.
The compiler is a 43-member Rust workspace organised into five layers,
plus a thin Layer 1.5 of shared protocol-type definitions to break what
would otherwise be a circular dependency between the type system and
the SMT backend.

## Quick start {#quick-start}

Run a short self-contained program that traverses the full compiler stack — lexer, parser, refinement type checker, CBGR borrow check, and VBC execution:

```verum
/// Compact end-to-end sample exercising parser, type checker, refinement, CBGR borrow, and VBC interpreter.
type Score is Int{>= 0 && <= 100};

fn average_score(scores: &List<Score>) -> Int {
    if scores.is_empty() { return 0; }
    let mut sum = 0;
    for s in scores {
        sum = sum + *s;
    }
    sum / scores.len()
}

fn main() {
    let scores: List<Score> = [80, 90, 100];
    let avg = average_score(&scores);
    assert_eq(avg, 90);
    print(f"pipeline overview avg={avg}");
}
```

## Reading paths

Depending on why you're here:

- **Just want to use Verum?** Skip this section. Go to
  [language/overview](/docs/language/overview).
- **Curious about the internals?** Read this page, then
  [compilation pipeline](/docs/architecture/compilation-pipeline),
  then [VBC bytecode](/docs/architecture/vbc-bytecode).
- **Contributing to the compiler?** Read this page, then
  [crate map](/docs/architecture/crate-map),
  then the crate whose area you're touching.
- **Debugging a compiler issue?** Find the likely crate in the
  [crate map](/docs/architecture/crate-map) and follow its `Key files`
  column.
- **Writing a tool (fuzzer, linter, translator)?** Read
  [VBC bytecode](/docs/architecture/vbc-bytecode) — VBC is the
  stable intermediate.

## The big picture

```mermaid
flowchart TD
    SRC[["Source (.vr)"]]

    subgraph L0["Layer 0 — Foundation"]
        L0A["verum_common · verum_error"]
    end

    subgraph L1["Layer 1 — Parsing"]
        L1A["Compile path: verum_lexer (native scanner) → verum_fast_parser → verum_ast"]
        L1B["IDE path: verum_parser · verum_syntax (lossless red-green tree)"]
    end

    subgraph L15["Layer 1.5 — Shared protocol types"]
        L15A["verum_protocol_types<br/>shared type defs (no logic)"]
    end

    subgraph L2["Layer 2 — Type system + verification"]
        L2A["verum_types<br/>infer · unify · refinement · cubical"]
        L2B["verum_cbgr<br/>reference-analysis suite (escape · NLL · Polonius · …)"]
        L2C["verum_smt<br/>capability-routed SMT layer"]
        L2D["verum_verification<br/>VCGen · Hoare · tactics"]
        L2E["verum_modules<br/>resolver · coherence · parallel loader"]
        L2F["verum_proof · verum_kernel · verum_source_proof<br/>portable verum-native/1 checkers · LCF trusted core"]
        L2G["verum_core<br/>typed pipeline IR"]
    end

    subgraph L3["Layer 3 — Execution (VBC-first)"]
        L3A["verum_vbc<br/>bytecode · Tier 0 interpreter · codegen"]
        L3B["verum_codegen<br/>Tier 1 LLVM AOT (CPU) · MLIR AOT (GPU)"]
    end

    subgraph L4["Layer 4 — Orchestration & tools"]
        L4A["verum_compiler<br/>pipeline · derives · hygiene"]
        L4B["verum_cli · verum_lsp · verum_dap"]
        L4C["verum_workbench<br/>Studio workspace · agent tools"]
        L4D["verum_stdlib_precompiler<br/>build-time stdlib archive"]
    end

    OUT[["Executable / interpreted result"]]

    SRC --> L0 --> L1A --> L15 --> L2
    SRC -.-> L1B -.-> L4B
    L2 -- "typed IR" --> L3
    L3 --> L4 --> OUT
```

## Key crates at a glance

| Crate | Role |
|-------|------|
| `verum_common`         | Semantic-type primitives (`List`, `Text`, `Map`, …) and shared layout constants. |
| `verum_fast_parser`    | Main recursive-descent parser — direct-to-AST on the compilation path. |
| `verum_ast`            | AST node definitions and meta-function registry. |
| `verum_syntax`         | Lossless red-green tree for the formatter and IDE (not on the compile path). |
| `verum_protocol_types` | Shared protocol / GAT / CBGR-predicate type definitions (no logic). |
| `verum_types`          | Inference, unification, refinement, cubical, dependent, exhaustiveness, computational properties. |
| `verum_cbgr`           | Reference-tier analysis suite (escape, NLL, Polonius, points-to, SMT-alias, …). |
| `verum_smt`            | Capability-routed SMT layer — portfolio executor with cross-validation between solver adapters. |
| `verum_verification`   | Hoare logic, VCGen, tactic evaluator, dependent verifier, certificate replay. |
| `verum_proof`          | Standalone `#![forbid(unsafe_code)]` portable `verum-native/1` dual substitution + NbE certificate checkers. |
| `verum_kernel`         | LCF-style trusted proof kernel core wrapping `verum_proof` plus meta-checker, axioms, and prover exporters. |
| `verum_source_proof`   | Out-of-process source-proof elaboration and bounded replay worker (`verum-source-replay`). |
| `verum_core`           | Typed pipeline IR — the stable contract between AST and kernel. |
| `verum_modules`        | Module resolution, coherence, parallel loader, cog resolver. |
| `verum_vbc`            | Bytecode, interpreter (Tier 0), VBC codegen, monomorphisation, archive format. |
| `verum_codegen`        | LLVM AOT (CPU, Tier 1) + MLIR AOT (GPU) backends. |
| `verum_compiler`       | Phase orchestration, derives, hygiene, embedded stdlib, incremental compiler. |
| `verum_lsp`            | LSP 3.17 server. |
| `verum_dap`            | Debug Adapter Protocol server. |
| `verum_workbench`      | Studio host, shared project analysis and reviewed agent operations. |
| `verum_cli`            | Command-line frontend (binary `verum`). |

The table highlights the primary components. Supporting crates include:

- `verum_lexer`, `verum_ast_derive`, and `verum_stdlib_precompiler`;
- `verum_error` and `verum_diagnostics` — error and diagnostic types;
- `verum_parser` — the lossless, incremental IDE parser consumed by
  `verum_lsp`, `vtest`, and integration tests (not on the compile path,
  which goes directly through `verum_fast_parser`);
- `verum_test_support`, `verum_integration_tests`;
- the seven in-tree LLVM / MLIR binding crates under `crates/llvm/`
  (`verum_llvm{,_sys,_derive}`, `verum_mlir{,_sys,_macro}`,
  `verum_tblgen`) — the project does not use `inkwell` or `melior`;
- two internal SMT solver binding crates (`cvc5-sys`, `z3-src`)
  behind `verum_smt`;
- the five runner crates under `vcs/`: `vtest`, `vbench`, `verum_vfuzz`
  (`vfuzz`), `isabelle_graph_import`, `meta_engines`.

See **[crate map](/docs/architecture/crate-map)** for the complete workspace
crate map with key files and entry points.

## Pipeline summary

```mermaid
flowchart TD
    P0["0 · stdlib"]
    P1["1 · parse (verum_fast_parser)"]
    P2["2 · meta registry"]
    P3["3 · expand"]
    P3A["3a · contracts (SMT)"]
    P4["4 · semantic + CBGR"]
    P4A["4a · autodiff"]
    P4B["4b · context"]
    P5["5 · VBC codegen"]
    P6["6 · monomorphization"]
    P7["7 · execute<br/>Tier 0 interp · Tier 1 AOT"]
    P75["7.5 · link (AOT only)"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A --> P4B --> P5 --> P6 --> P7 --> P75
```

MIR is **not** in the main pipeline — it exists only to serve the SMT
verifier and advanced optimisation passes. Full phase detail:
**[compilation pipeline](/docs/architecture/compilation-pipeline)**.

## Capability maturity

### Production

- Bidirectional type inference with dataflow-sensitive narrowing.
- Refinement types with SMT discharge. `@verify(...)` accepts 27
  spellings that project onto three levels — `runtime`, `static`, and
  `proof`. `formal`, `thorough`, `certified`, `fast`, `synthesize`,
  `complexity_typed` and the three `coherent_*` variants all collapse to
  `proof`; the finer strategy they name is dispatched downstream by
  `VerifyStrategy`, not by the level (`verum_verification::level`,
  `VerificationLevel::from_annotation`).
- Dependent types — Π, Σ, path types, computational univalence.
- Cubical normaliser with HoTT primitives and HITs.
- Capability-routed SMT layer that classifies obligations by theory
  signature and picks the best solver adapter; obligations marked
  high-assurance can be cross-validated by running multiple adapters
  in parallel.
- VBC bytecode with a dispatch-table Tier 0 interpreter.
- Tier 1 LLVM AOT codegen with tier-aware CBGR lowering
  (`Ref` / `RefChecked` / `RefUnsafe`) and direct LLVM IR / `.ll`
  intrinsic modules with zero project-authored C/C++ shims.
- CBGR memory safety — a multi-module analysis suite (escape, NLL,
  Polonius, points-to, SMT-alias, ownership, lifetime, concurrency, …)
  feeding per-reference tier decisions.
- Module system: seven visibilities — `public`, `public(cog)`,
  `public(super)`, `public(in path)`, `internal`, `protected`, and
  private by default (`verum_ast::decl::Visibility`) — plus coherence
  (orphan + overlap + specialisation), cycle-break strategy ranking and
  parallel loading.
- Structured concurrency: `async`, `await`, `spawn`, `nursery`,
  work-stealing executor.
- Resource types the compiler counts: `type affine T` (at most once)
  and `type linear T` (exactly once). The exactly-once obligation is
  checked at every `return` as well as at the end of a body; a function's
  own parameters are exempt, because a parameter arrives by being moved
  in and its scope end is where it is destroyed.
- Capability attenuation as types: `T with [Read, Write]` may be passed
  where `T with [Read]` is required, and not the reverse
  (`error<E411>`). An unrestricted `T` satisfies any restriction — it
  states no restriction, so passing it is itself an attenuation. Note
  that the word "capability" is distinct from "capability-routed SMT",
  which refers to SMT solver theory routing.
- LSP 3.17 server, DAP debug server, Studio workspace, REPL.
- A CLI covering the full project lifecycle (build, run, test,
  check, lint, fmt, audit, bench, doc, doctor, publish, …).

### Validated

- MLIR GPU AOT path (`verum.tensor` → `linalg` → `gpu` → PTX / HSACO /
  SPIR-V / Metal) triggered by `@device(gpu)`.
- Proof-carrying VBC archives with `verum-native/1` dual substitution +
  NbE replay (`verum_proof`). `verum export` supports `typed-ir` and
  `owl2-fs` and refuses external proof-assistant theorem export
  fail-closed (exit code `106`), while `verum audit --kernel-soundness`
  and `--external-prover-replay` export the abstract 38-rule
  kernel-soundness schema catalogue for Lean, Coq, Isabelle (structural
  fragment), and Agda (inventory).
- Autodiff (VJP) generation for `@differentiable` functions.
- Coinductive types with productivity analysis.

### Experimental

- Experimental JIT execution modes (`CompilationMode::Jit` via LLVM
  `ExecutionEngine` and `CompilationMode::MlirJit` via MLIR
  `ExecutionEngine`) for interactive hot-reload workflows — not
  production execution tiers.
- CPU path through MLIR (LLVM remains the production CPU backend).
- Advanced refinement reflection with quantifier instantiation hints.
- Separation-logic extensions in `verum_verification`.

## Invariants of the system

These invariants hold across every code path and every phase. If you
find an exception, it is almost certainly a bug:

### 1. VBC is the single intermediate

Every source program compiles to VBC. Neither the Tier 0 interpreter
nor the Tier 1 LLVM AOT backend consumes raw AST directly to execute a
program. Bypassing VBC would fragment semantics across tiers and is a
prohibited design direction.

### 2. Verification is monotone up the ladder

If a function passes `@verify(proof)` it passes every looser level
(`static`, `runtime`). Upgrading a level never makes a function
suddenly valid — only invalid — so callers can rely on the tighter
guarantees of their callees.

This is a design property, not a runtime re-check. `VerificationLevel`
(`Runtime`, `Static`, `Proof`) does not derive `Ord`, and nothing in
the pipeline re-runs a function at a looser level to confirm the
implication. It holds because the levels are nested by construction —
the looser analyses are strictly weaker obligations over the same
verification conditions — and every verification pass preserves that
monotonicity.

### 3. CBGR demotions are explicit

The compiler may **promote** `&T` to `&checked T` silently when escape
analysis succeeds. It may never **demote** silently — a tier-2
`&unsafe T` always requires an `unsafe` block at the source level.

Compiling `fn read(r: &unsafe Cell) -> Int { r.n }` and calling it as
`read(&unsafe c)` outside an `unsafe` block is rejected:

```text
error: unsafe reference requires unsafe block: `unsafe { &unsafe expr }`
```

### 4. Contexts propagate; they are never ambient

A function's `using [...]` clause is authoritative. A callee cannot
acquire a context the caller didn't provide. A spawned task
inherits the parent's context stack by default, while explicit forwarding
(`spawn using [...]`) drops everything else.

### 5. No hidden allocation

Use `Heap.new(value)` for a unique owner and `Shared.new(value)` for a
reference-counted owner. Collections can reserve storage with
`with_capacity(n)`. Arena pools expose their own allocation API.

### 6. Exhaustiveness is checked where it can be decided

A `match` over a variant type or a `Bool`, with no guard on any arm,
must cover every case; a missing case produces `error<E0601>`, not a
runtime panic. Active patterns are opaque — a catch-all `_ => …` is
required when they are the only alternatives.

What is deliberately not checked for exhaustiveness:

```verum
type Shade is Red | Green | Blue;

fn pick(c: Shade, n: Int) -> Int {
    match c {
        Shade.Red   if n > 0 => 1,
        Shade.Green          => 2,
    }                        // accepted — an arm carries a guard,
}                            // and Shade.Blue is not covered at all

fn small(n: Int) -> Int {
    match n {
        0 => 1,
        1 => 2,
    }                        // accepted — Int has no finite
}                            // constructor set to be exhaustive over
```

A guard makes static coverage imprecise (the checker cannot decide in
general whether `Red if n > 0` covers `Red`), and `Int`, `Float`, and
`Text` have no finite set of constructors to enumerate. Exhaustiveness
checking applies specifically to unguarded matches over finite sum types
and `Bool`.

### 7. Computational properties and contexts are visible in the type

Verum separates two orthogonal mechanisms and exposes both in every
function signature:

- **Context System (runtime dependency injection)** — declared with
  `context`, installed with `provide`, and requested via
  `using [Logger, Database, ...]`. Standard-library contexts in
  `core/context/standard.vr` (`Logger`, `Database`, `Auth`, `Config`,
  `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem`, plus the
  re-exported `Random` from `core/context/random.vr`) and user-defined
  contexts are never ambient; a call
  site sees every required runtime dependency in the signature.
- **Computational Properties (compile-time side-effect tracking)** —
  `Pure`, `IO`, `Async`, `Fallible`, and `Mutates` are tracked at
  compile time with zero runtime overhead (`verum_types/src/computational_properties.rs`)
  and surfaced in signatures such as `async fn` and `throws(E)`.

Built-in primitives such as `print`, `assert`, and `panic` do not
require a `using [...]` clause, while user-defined and standard-library
contexts always do.

### 8. A resource obligation is counted, not suggested

`type affine T` is at most once and `type linear T` is exactly once,
and both are enforced by the compiler rather than by a lint. Dropping a
`linear` value — reaching the end of a function or a `return` while
still holding one — produces `error<E303>: linear value '...' must be
consumed exactly once`. A function's own parameters are exempt: a
parameter arrived by being moved in and its scope end is where it is
destroyed, which allows canonical consumers such as `fn close(h: Handle) { }`.

Consuming a value in each arm of a `match` is accepted because exactly
one arm runs; consuming it in one arm and using it again after the
`match` is rejected.

### 9. A capability may be given away, never acquired

`T with [Read, Write]` may be passed where `T with [Read]` is required.
The reverse is `error<E411>`, naming what the value carries and what was
required. An unrestricted `T` satisfies any restriction — it states no
restriction, i.e. full rights, so passing it is itself an attenuation.

A capability restricts what may be done with a value; it does not change
what the value is, so a restricted record is still a record and its
fields remain reachable — `fn narrow(s: Store with [Read]) -> Int { s.n }`
compiles, and callers passing either `Store with [Read, Write]` or an
unrestricted `Store` satisfy it cleanly.

## Data flow across layers

```mermaid
flowchart TD
    SRC[".vr source"]
    RG["Red-green tree<br/>lossless syntax (verum_parser · verum_syntax)"]
    AST["Abstract syntax tree<br/>(verum_lexer · verum_fast_parser)"]
    NR["Name-resolved AST"]
    TA[TypedAST]
    VA[VerifiedAST]
    EA["Expanded AST"]
    VBC["VBC modules"]
    OUT["Executable / .cog archive"]
    LSP[["verum_lsp · rename · format ·<br/>structured edits"]]
    CBGR[["CBGR analysis<br/>(parallel)"]]
    MONO[["monomorphisation<br/>(parallel)"]]
    T0[["Tier 0: VBC interpreter"]]
    T1[["Tier 1 AOT: LLVM IR → native · MLIR → GPU"]]

    SRC -- "direct-to-AST parse (compile path)" --> AST
    SRC -. "lossless incremental parse (IDE path)" .-> RG
    RG -.-> LSP
    AST -- "resolve + modules" --> NR
    NR -- "type inference" --> TA
    TA -.-> CBGR
    TA -- "refinement + SMT" --> VA
    VA -- "macro expansion<br/>+ hygiene" --> EA
    EA -.-> MONO
    EA -- "VBC lowering" --> VBC
    VBC --> T0
    VBC --> T1
    T0 --> OUT
    T1 --> OUT
```

The compilation path parses `.vr` source directly to AST via
`verum_lexer` and `verum_fast_parser` with no red-green tree allocation.
The lossless red-green tree (`verum_parser` / `verum_syntax`) runs on a
separate IDE branch dedicated to `verum_lsp`, formatting, and
incremental editor operations. Dashed arrows inside the compilation
pipeline mark parallel passes that feed into lowering.

## Key design decisions (and why)

### Why VBC as the stable IR?

A stable bytecode gives:
- A **single lowering** from source to execution; no fork between
  interpreted and compiled paths.
- A **tooling surface** for inspectors, disassemblers, fuzzers, and
  cross-cog caches.
- **Proof-carrying distribution** — cogs ship as `.cog` archives
  containing VBC plus optional proof certificates; validators can
  recheck without re-parsing Verum source.

### Why capability-routed SMT?

Different solver implementations have different strengths — some
are stronger on linear arithmetic and quantifier-free fragments,
others on strings, bitvectors with interpretation, finite-model
finding, or specific theory combinations. The capability router
classifies each obligation by its theory signature and dispatches
to the adapter best suited to it. The portfolio executor can also
cross-validate by running multiple adapters in parallel for
high-assurance obligations. The interface is solver-agnostic so
adapters can be swapped without touching the verification
pipeline.

### Why three CBGR tiers?

A single tier forces a trade-off: either pay the per-deref check
everywhere or push manual lifetime safety onto raw pointers. Three
tiers let the compiler promote automatically where escape analysis
proves safety, keep runtime generational checks by default where
references escape, and charge for safety only where it is needed.

### Why unified `verum_compiler` phase orchestrator?

Phases have non-trivial dependencies — CBGR needs types but also
narrowed types from guards; macro expansion can produce new types
that restart inference. A single orchestrator with a declarative
phase DAG is easier to reason about than per-crate phase
implementations.

## Documents in this section

- **[Compilation pipeline](/docs/architecture/compilation-pipeline)**
  — phases 0 through 7.5 in detail.
- **[VBC bytecode](/docs/architecture/vbc-bytecode)** — opcode map,
  module format, interpreter.
- **[Runtime tiers](/docs/architecture/runtime-tiers)** — Tier 0
  interpreter vs Tier 1 AOT, GPU dual-path, async scheduler.
- **[CBGR internals](/docs/architecture/cbgr-internals)** — header
  layout, capability bits, VBC tier opcodes, MLIR dialect.
- **[Codegen](/docs/architecture/codegen)** — LLVM AOT (CPU) and MLIR
  AOT (GPU) backends.
- **[Intrinsic and ABI contracts](/docs/architecture/intrinsic-and-abi-contracts)**
  — VBC intrinsic dispatch authority, zero-C-shim lowering, returned-reference
  and FFI byte-buffer contracts.
- **[Stdlib ring architecture](/docs/architecture/stdlib-ring-architecture)**
  — layered `core/` standard-library rings and dependency boundaries.
- **[No-libc architecture](/docs/architecture/no-libc-architecture)**
  — Tier 1 AOT OS boundaries and link-audit rules.
- **[Trusted kernel](/docs/architecture/trusted-kernel)** —
  `verum_proof`, `verum_kernel`, and TCB boundaries.
- **[SMT integration](/docs/architecture/smt-integration)** — how solver adapters are wired in.
- **[Verification pipeline](/docs/architecture/verification-pipeline)**
  — Phase 3a + Phase 4 solver internals.
- **[Incremental compilation](/docs/architecture/incremental-compilation)**
  — fingerprinting and cache strategy.
- **[Execution environment (θ+)](/docs/architecture/execution-environment)**
  — per-task unified memory / capabilities / recovery / concurrency.
- **[Crate map](/docs/architecture/crate-map)** — all 43 workspace
  crates with key files and build order.
