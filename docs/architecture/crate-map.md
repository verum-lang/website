---
sidebar_position: 8
title: Crate Map
description: "Verum documentation: Crate Map."
---

# Crate Map

Every crate in the Verum compiler workspace — all 43 members declared in
the root `Cargo.toml` — with its role and representative entry points.
The workspace is a single Cargo workspace rooted at the repository; the
`Layer 0 → Layer 4` partition below reflects build dependency order
rather than directory layout.

## Quick start {#quick-start}

Run a small module that exercises the full compiler crate stack — from `verum_lexer` and `verum_fast_parser` through `verum_types` to `verum_vbc`:

```verum
/// Minimal module exercising the full crate stack from `verum_lexer` to `verum_vbc`.
type CrateLayer is { name: Text, level: Int };

fn main() {
    let layers: List<CrateLayer> = [
        CrateLayer { name: "verum_common", level: 0 },
        CrateLayer { name: "verum_fast_parser", level: 1 },
        CrateLayer { name: "verum_types", level: 2 },
        CrateLayer { name: "verum_vbc", level: 3 },
    ];
    assert_eq(layers.len(), 4);
    assert_eq(layers[3].name, "verum_vbc");
    print(f"crate-map verified {layers.len()} layers up to {layers[3].name}");
}
```

## Layer 0 — Foundation

| Crate | Purpose | Key files |
|-------|---------|-----------|
| `verum_common` | Shared semantic-type primitives (`List`, `Text`, `Map`, `Set`, `Maybe`, `Shared`), canonical CBGR layout constants, and allocation-header offsets — depended on by every other compiler crate. | `semantic_types.rs`, `layout.rs`, `cbgr.rs`, `shared.rs` |
| `verum_error`  | Centralised error hierarchy: a single `VerumError` reachable from every crate, so cross-crate errors compose without dynamic error boxing. | `error.rs`, `unified.rs`, `context.rs` |

## Layer 1 — Parsing

| Crate | Purpose | Key files |
|-------|---------|-----------|
| `verum_lexer`        | Native zero-dependency hand-written scanner with O(1) bounded stack frames, plus lossless trivia lexing for IDE tooling. | `scanner.rs`, `unicode_tables.rs`, `token.rs`, `lexer.rs`, `lossless.rs` |
| `verum_fast_parser`  | Main recursive-descent parser — direct-to-AST with zero lossless-tree overhead. The active parser used by the compilation pipeline. | `decl.rs`, `expr.rs`, `ty.rs`, `stmt.rs`, `pattern.rs`, `proof.rs`, `parser.rs`, `recovery.rs`, `attr_validation.rs`, `safe_interpolation.rs` |
| `verum_parser`       | The IDE parser: lossless (`syntax_bridge::LosslessParser`) and incremental (`IncrementalDocument`). Not on the compilation path — `verum_fast_parser` owns compilation — but used by `verum_lsp` for formatting, diagnostics, and semantic tokens, as well as `vtest` and integration tests. | `syntax_bridge.rs`, `incremental.rs`, `ast_sink.rs`, `recovery_parser.rs` |
| `verum_ast`          | AST node definitions, meta-function registry (`meta_fn.rs`), and structural source-definition encoding. | `expr.rs`, `ty.rs`, `pattern.rs`, `decl.rs`, `meta_fn.rs`, `source_definition.rs` |
| `verum_ast_derive`   | Procedural macro crate (`#[derive(DefinitionNode)]`) generating shallow, structurally bounded field encoders for `verum_ast` definition identity. | `lib.rs` |
| `verum_syntax`       | Lossless (red–green) syntax tree infrastructure used by the formatter, IDE, and structured-edit tooling. | `lib.rs`, `green.rs`, `red.rs`, `syntax_kind.rs`, `incremental.rs` |

## Layer 1.5 — Shared protocol types

| Crate | Purpose | Key files |
|-------|---------|-----------|
| `verum_protocol_types` | Foundational protocol / GAT / CBGR-predicate / specialisation-lattice **type definitions only**, with no verification logic. Sits between `verum_ast` and the type/SMT crates so `verum_types` and `verum_smt` can both depend on it without circularity. | `lib.rs`, `protocol_base.rs`, `gat_types.rs`, `cbgr_predicates.rs`, `specialization.rs` |

## Layer 2 — Type system & verification

| Crate | Purpose | Key files |
|-------|---------|-----------|
| `verum_types`        | Type inference, unification, refinement types, dependent types, cubical types, protocol coherence, exhaustiveness, context resolution, computational properties, kind inference, variance, QTT usage tracking, and sharded `VRMETA2` metadata indexing. | `infer/`, `unify.rs`, `refinement.rs`, `cubical.rs`, `cubical_bridge.rs`, `protocol.rs`, `exhaustiveness/`, `proof_obligations.rs`, `computational_properties.rs`, `core_metadata.rs`, `core_metadata_index.rs`, `core_pipeline.rs` |
| `verum_cbgr`         | Three-tier reference-analysis suite (CBGR — Counter-Based Generation Reference). All compile-time analyses that decide whether a `&T` reference can be promoted from Tier 0 (default, runtime-checked) to Tier 1 (proven safe). | `tier_analysis.rs`, `escape_analysis.rs`, `ownership_analysis.rs`, `concurrency_analysis.rs`, `lifetime_analysis.rs`, `nll_analysis.rs`, `polonius_analysis.rs`, `smt_alias_verification.rs`, `points_to_analysis.rs`, `predicate_abstraction.rs`, `dominance_analysis.rs` |
| `verum_smt`          | Capability-routed SMT layer: portfolio executor over a pluggable solver-adapter trait, certificate store, proof-replay bridge, refinement / dependent / exhaustiveness backends, cubical tactics, separation-kernel bridge. The backend interface is solver-agnostic; concrete adapters live behind feature flags. | `capability_router.rs`, `portfolio_executor.rs`, `solver_adapters.rs`, `solver_capability.rs`, `proof_search.rs`, `cubical_tactic.rs`, `cert_store.rs`, `refinement_backend.rs`, `dependent_backend.rs`, `exhaustiveness_backend.rs`, `separation_kernel_bridge.rs` |
| `verum_verification` | Hoare logic, VCGen, gradual verification levels, tactic evaluation, dependent verifier, certificate replay, kernel re-check entry point. | `hoare_logic.rs`, `vcgen.rs`, `level.rs`, `proof_validator.rs`, `tactic_evaluation.rs`, `dependent_verification.rs`, `cert_replay.rs`, `kernel_recheck.rs`, `passes/` |
| `verum_proof`        | Portable, `#![forbid(unsafe_code)]` native proof-term checker with zero compiler or SMT solver dependencies. Owns the `verum-native/1` (and `verum-native-funext/1`) dual substitution (`proof_checker.rs`) + NbE (`proof_checker_nbe.rs`) certificate checkers, bounded replay admission and worker-process isolation, Lean export, and the standalone `verum-proof` binary. | `proof_checker.rs`, `proof_checker_nbe.rs`, `admission.rs`, `derivation.rs`, `limits.rs`, `process.rs`, `lean_export.rs`, `main.rs` |
| `verum_kernel`       | **LCF-style trusted proof kernel core.** Re-exports `verum_proof`'s dual substitution + NbE checkers (`proof_checker.rs`, `proof_checker_nbe.rs`) and provides the meta universe-lift checker, proof trees, axiom registry, canonical-rule battery, differential kernel registry, intrinsic dispatch, ATS-V architectural type checking, separation logic, and soundness-schema exporters that emit the abstract 38-rule kernel-soundness schema catalogue for Lean, Coq, Isabelle (structural fragment), and Agda (inventory) — distinct from `verum export`, which refuses external proof-assistant theorem export fail-closed with exit code `106`. Audit budget: a single reviewer in one session. | `proof_checker.rs`, `proof_checker_nbe.rs`, `proof_checker_meta.rs`, `proof_tree.rs`, `axiom.rs`, `kernel_registry.rs`, `canonical_battery.rs`, `intrinsic_dispatch.rs`, `differential.rs`, `arch.rs`, `arch_anti_pattern.rs`, `soundness/` |
| `verum_source_proof` | Out-of-process source-proof verification and scoped elaboration (`verum-source-replay` binary). Elaborates exact Verum source through `verum_fast_parser` into portable `verum_proof` native judgments and runs untrusted replay inside a resource-bounded host worker process. | `lib.rs`, `main.rs`, `profile.rs`, `scoped.rs`, `finite.rs` |
| `verum_core`         | Typed pipeline IR — the stable contract between `verum_ast` and `verum_kernel`, extracted so verification stages share one IR rather than re-deriving facts from raw AST nodes. | `expr.rs`, `ty.rs`, `module.rs`, `obligation.rs` |
| `verum_diagnostics`  | Error formatting, spans, labels, code frames, and rich diagnostic renderers. | `diagnostic.rs`, `renderer.rs`, `rich_renderer.rs` |
| `verum_modules`      | Module resolution, parallel loader, coherence checker, cog resolver, file-mount handling, refinement-info propagation, visibility & export tables. | `loader.rs`, `resolver.rs`, `coherence.rs`, `parallel.rs`, `cog_resolver.rs`, `file_mount.rs`, `exports.rs`, `imports.rs`, `visibility.rs` |

## Layer 3 — Execution (VBC-first)

| Crate | Purpose | Key files |
|-------|---------|-----------|
| `verum_vbc`     | Verum Bytecode: instruction set, serialiser/deserialiser, archive (`.vbca`) format, interpreter (Tier 0), VBC codegen from typed source/IR, monomorphiser, intrinsics registry, FFI marshalling/trampolines, in-memory linker, CBGR runtime checks. | `instruction.rs`, `bytecode.rs`, `format.rs`, `module.rs`, `archive.rs`, `serialize.rs`, `deserialize.rs`, `interpreter/`, `codegen/`, `intrinsics/`, `ffi/`, `mono/`, `linker.rs`, `cbgr.rs`, `cbgr_analysis.rs`, `value.rs`, `validate.rs` |
| `verum_codegen` | LLVM (CPU, Tier 1 AOT) and MLIR (GPU, `@device(gpu)`) backends. Lowers VBC directly to LLVM IR (plus embedded `.ll` intrinsic modules — zero C/C++ shims) or MLIR GPU dialects; LLVM side covers target-triple gating, syscall registry, register/SIMD/MMIO/interrupt IR, and runtime IR helpers; MLIR side covers AOT GPU binary emission, dialect plumbing, and experimental JIT. | `llvm/vbc_lowering.rs`, `llvm/instruction.rs`, `llvm/target_triple.rs`, `llvm/syscall_registry.rs`, `llvm/runtime.rs`, `llvm/platform_ir.rs`, `llvm/native_intrinsic.rs`, `mlir/vbc_lowering.rs`, `mlir/aot/`, `mlir/jit/`, `mlir/dialect/`, `link.rs`, `proof_export.rs` |

## Layer 4 — Orchestration & tools

| Crate | Purpose | Key files |
|-------|---------|-----------|
| `verum_compiler`    | Compilation pipeline orchestration: phases, derives, hygiene, archive context loader, embedded-stdlib bootstrap, `VRMETA2` metadata sidecar loading, content-addressed storage, incremental compiler, single-module path, staged pipeline, lint engine, semantic query, target spec, linker config, profile system. | `pipeline.rs`, `pipeline/`, `phases/`, `derives/`, `hygiene/`, `passes/`, `archive_ctx_loader.rs`, `archive_metadata.rs`, `embedded_stdlib.rs`, `embedded_stdlib_metadata.rs`, `core_source.rs`, `core_compiler.rs`, `core_cache.rs`, `precompile.rs`, `incremental_compiler.rs`, `staged_pipeline.rs`, `linker_config.rs`, `lint.rs`, `quote.rs` |
| `verum_stdlib_precompiler` | Standalone binary that produces `target/precompiled-stdlib/runtime.vbca` and its `VRMETA2` metadata companion. Invoked by `verum_compiler/build.rs` when the cached archive's BLAKE3 checksum is stale. Stays out of `verum_cli` to avoid the chicken-and-egg of a CLI that needs an embedded archive in order to build. | `main.rs` |
| `verum_lsp`         | Language Server Protocol implementation (LSP 3.17): completion, diagnostics, hover, code actions, semantic tokens, refinement validation, exhaustiveness hints, CBGR hints, inline values, type hierarchy, workspace index, script-mode parsing. | `backend.rs`, `completion.rs`, `quick_fixes.rs`, `diagnostics.rs`, `hover.rs`, `exhaustiveness.rs`, `cbgr_hints.rs`, `refinement_validation.rs`, `semantic_tokens.rs`, `workspace_index.rs`, `source_parsing.rs`, `project_context.rs` |
| `verum_dap`         | Debug Adapter Protocol server. | `adapter.rs`, `server.rs`, `session.rs`, `variables.rs` |
| `verum_workbench`   | Studio host, project analysis, reviewed agent operations, out-of-process source-proof integration, and browser workspace UI. | `src/`, `ui/` |
| `verum_cli`         | Command-line frontend (binary `verum`). Houses every subcommand: `build`, `run`, `test`, `check`, `lint`, `fmt`, `lsp`, `dap`, `studio`, `repl`, `bench`, `analyze`, `audit`, `cache`, `cog-registry`, `doc`, `doctor`, `explain`, `init`, `llm-tactic`, `package` (`publish`/`search`), `proof-draft`, `proof-repair`, `proof-repl`, `stdlib`, `verify`, `watch`, … | `main.rs`, `commands/` |
| `verum_integration_tests` | Workspace-wide end-to-end integration suite. | `lib.rs` |
| `verum_test_support` | Shared helpers the test suites build on, so fixtures and timing harnesses are written once rather than per crate. | `lib.rs` |

## Conformance runners (`vcs/`)

Five workspace members live outside `crates/`. They are part of the
Cargo workspace build rather than a separate repository.

| Crate | Purpose | Key files |
|-------|---------|-----------|
| `vtest`  | The conformance-suite runner. Reads the `@test:` / `@level:` / `@tier:` directives at the top of every `.vr` spec and executes the phase each one names — parse, typecheck, verify, compile, run, or a differential across tiers. | `vcs/runner/vtest` |
| `vbench` | Benchmark runner for the `L4-performance` tier. | `vcs/runner/vbench` |
| `verum_vfuzz` (`vfuzz` binary) | Property-based fuzzing harness over the conformance corpus. | `vcs/runner/vfuzz` |
| `isabelle_graph_import` | Imports an Isabelle theory graph, for the external-prover cross-checking path. | `vcs/tools/isabelle_graph_import` |
| `meta_engines` | Differential harness comparing the compile-time meta-execution engines over the same input. | `vcs/differential/meta_engines` |

## External bindings

The `crates/llvm/` sub-workspace contains the in-tree LLVM/MLIR
bindings — Verum does **not** use `inkwell` or `melior`; the
LLVM/MLIR surface is owned in-tree so the compiler can pin
exactly the LLVM 23.1.8 API it relies on.

| Crate | Purpose |
|-------|---------|
| `verum_llvm_sys`      | Low-level FFI bindings to LLVM and LLD, built from local sources. |
| `verum_llvm`          | Safe Rust wrapper over `verum_llvm_sys` with fine-grained optimisation control. |
| `verum_llvm_derive`   | Procedural macros for `verum_llvm`. |
| `verum_mlir_sys`      | Low-level FFI bindings to the MLIR C API. |
| `verum_mlir`          | Safe Rust bindings over `verum_mlir_sys`. |
| `verum_mlir_macro`    | Procedural macros for `verum_mlir`. |
| `verum_tblgen`        | Safe Rust bindings to TableGen. |

Two additional workspace members (`crates/cvc5-sys` and
`crates/z3-src`, bringing the workspace total to 43 members alongside
the 41 crates listed in the tables above) provide internal SMT solver
bindings consumed exclusively by `verum_smt`. The public verification
layer remains solver-agnostic and does not bind language semantics to
any external solver vendor.

## Build order

`cargo` resolves the dependency DAG automatically; the
conceptual order is:

```
1.  verum_common, verum_error, verum_syntax, verum_proof, verum_test_support
2.  verum_ast_derive → verum_ast
3.  verum_lexer, verum_diagnostics, verum_protocol_types
4.  verum_fast_parser, verum_parser
5.  verum_core, verum_kernel, verum_source_proof
6.  verum_cbgr, verum_modules
7.  verum_vbc
8.  verum_types
9.  verum_smt
10. verum_verification
11. verum_codegen
12. verum_compiler
13. verum_stdlib_precompiler  (build-time tool, invoked by verum_compiler/build.rs)
14. verum_lsp, verum_dap, verum_workbench, verum_cli, verum_integration_tests
```

The LLVM/MLIR sub-workspace under `crates/llvm/` builds in its
own internal order (`*_sys` → `*_derive` / `*_macro` → safe
wrappers) and is consumed by `verum_codegen` (and `verum_mlir` by
`verum_vbc`).

## See also

- **[Architecture overview](/docs/architecture/overview)** — how the
  crates compose into the five-layer pipeline.
- **[Compilation pipeline](/docs/architecture/compilation-pipeline)**
  — phases in execution order.
- **[Trusted kernel](/docs/architecture/trusted-kernel)** —
  what is and is not in the TCB, and how `verum_proof` and `verum_kernel`
  keep the checking core small while exporting the abstract 38-rule
  kernel-soundness schema catalogue for Lean, Coq, Isabelle (structural
  fragment), and Agda (inventory) (distinct from `verum export`, which
  refuses external proof-assistant theorem export with exit code `106`).
- **[CBGR internals](/docs/architecture/cbgr-internals)** —
  the analysis suite inside `verum_cbgr`.
- **[VBC bytecode](/docs/architecture/vbc-bytecode)** —
  the format and interpreter at the heart of `verum_vbc`.
