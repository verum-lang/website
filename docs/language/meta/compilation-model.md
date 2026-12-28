---
sidebar_position: 2
title: Compilation Model
description: How Verum's compiler schedules metaprogramming — multi-pass architecture, meta sandbox, determinism guarantees, and resource limits.
---

# The metaprogramming compilation model

Metaprogramming is built into Verum's compilation pipeline rather than bolted
on as a text preprocessor. This page explains **when** compile-time code runs,
**what** the sandbox permits and forbids, and **which** resource limits guard
every evaluation.

## Quick Start {#quick-start}

Compute an aligned layout constant during compile-time evaluation and reuse the
same `@const` function at runtime:

```verum
@const
fn align_up(size: Int, align: Int) -> Int {
    ((size + align - 1) / align) * align
}

const HEADER_ALIGNED: Int = align_up(20, 8);

fn main() {
    assert_eq(HEADER_ALIGNED, 24);
    assert_eq(align_up(16, 8), 16);
    print(f"meta-compilation ok: aligned={HEADER_ALIGNED}");
}
```

## The chicken-and-egg problem

In a naive single-pass pipeline, name resolution wants every generated item to
exist before running, while macro expansion wants declared types and cross-file
items to be visible before expanding.

Verum avoids this conflict with a **multi-pass compilation model** that
registers declarations across all modules before running expansion or semantic
checking.

### Pass 1 — Parse + Register

Source files in the cog are parsed into ASTs, and the meta-registry phase
(`crates/verum_compiler/src/phases/meta_registry_phase.rs`) scans top-level
declarations before any macro expansion runs:

- Registers `meta fn` declarations, `@derive_macro("Name")` handlers,
  `@tagged_literal("tag")` handlers, `@interpolation_handler("name")` handlers,
  and `@differentiable` declarations into `MetaRegistry` and `LiteralRegistry`.
- Records `extern` FFI declarations so the meta sandbox can block compile-time
  calls into foreign functions.
- Checks for circular dependencies across meta functions (`M005`).

At the end of Pass 1, the compiler has a cross-file view of all registered
handlers regardless of file or declaration order.

### Pass 2 — Expand Macros

Using the Pass-1 registries, `MacroExpansionPhase`
(`crates/verum_compiler/src/phases/macro_expansion.rs`, wired into
`verum_compiler::api::compile_with_config`) expands compile-time constructs:

1. Built-in derives generate ordinary `implement` blocks (`verum_compiler::api::compile_with_config` runs `expand_source_derives` for `Clone`, `PartialEq`, `Eq`, `Hash`, `TypedRow`, and `MysqlTypedRow` before Pass 1; `MacroExpansionPhase` uses `DeriveRegistry::new()` covering `Debug`, `Default`, `Serialize`, `Deserialize`, `Display`, `Error`, `Builder`, `ShellRender`, and `Command` alongside those six, while `Ord` is injected on the project parse path in `pipeline/derive_inject.rs`).
2. Tagged literals (`LiteralKind::Tagged`) are parsed and validated through
   `LiteralRegistry`.
3. `MetaLinter` analyses meta functions for unsafe patterns (`@safe`/`@unsafe`).
4. Quote splices are expanded under the hygiene system, followed by a
   post-splice hygiene check to catch accidental capture.

:::note{title="Default CLI pipeline vs MacroExpansionPhase"}

The default CLI `CompilationPipeline` (`verum check`, `verum run`,
`verum build`) does not invoke `LiteralRegistry::parse_literal` on tagged
literals: `verum_fast_parser` checks basic structure for `json#` and `sh#`,
`verum_types` assigns nominal tag types, and `verum_vbc` lowers `sh#` directly
to `ShellCommand.new(...)`. See
**[Tagged literals](/docs/language/tagged-literals)** and
**[Literal handlers](./literal-handlers)** for the exact pipeline boundary.

:::

### Pass 3 — Semantic Analysis

After expansion, type inference, refinement checking, CBGR analysis, context
checking, and verification run on the expanded AST. Error messages and LSP
diagnostics operate on the expanded code with source spans pointing back to
originating locations.

### Cross-file resolution in practice

```verum
// file: domain/user.vr
public type User is { id: Int, name: Text, email: Text };

// file: api/endpoints.vr
mount domain.user.User;

@derive(Clone, PartialEq, Hash)
public type UserRecord is {
    user: User,
    active: Bool,
};
```

Because Pass 1 registers declarations across all modules before Pass 2 expands
attributes, `UserRecord`'s derives see `User` without manual file ordering or
forward declarations.

## The meta sandbox

Because a `meta fn` runs inside the compiler, unrestricted I/O, clocks,
randomness, or subprocesses would break reproducible builds and incremental
caching. Verum enforces a **sandbox** on compile-time execution across parsing,
static linting, and evaluation.

### What the sandbox allows

| Category | Allowed operations |
|----------|--------------------|
| Pure computation | All arithmetic, logic, control flow, pattern matching |
| Collections | `List`, `Map`, `Set`, `Text` |
| Quoting | `quote { ... }`, `QuoteBuilder`, `TokenStream` manipulation |
| Reflection | `TypeInfo`, `AstAccess`, `SourceMap`, `DepGraph`, `ProjectInfo`, `CodeSearch`, `Schema` |
| Diagnostics | `CompileDiag.emit_error`, `emit_warning`, `emit_note`, `emit_help`, `diagnostic()` |
| Hygiene | `Hygiene.gensym`, `call_site`, `def_site`, `mixed_site`, `invocation_id`, `stage_unique_ident` |
| Build assets | `BuildAssets.load`, `load_text`, `exists`, `list_dir`, `metadata` (project-scoped read-only) |
| Caching | `MacroState.cache_get`, `cache_set`, `memo`, `depend_on_file`, `depend_on_type` |
| Parallel meta work | `meta async fn` for CPU-bound compile-time work |

### What the sandbox forbids

| Category | Forbidden operations | Error code |
|----------|----------------------|------------|
| Network I/O | Sockets, HTTP clients, any network call | `M306` |
| Unscoped file I/O | Any filesystem write, or any read outside `BuildAssets` / project root (`..` or absolute paths) | `M306`, `M308` |
| Clock and randomness | System clocks, monotonic timers, RNGs | `M301` |
| Process spawning & FFI | Subprocess execution and `extern` FFI calls | `M301` |
| `unsafe` blocks | Raw pointer / `unsafe` constructs inside meta code | `M307` |
| Mutable globals | Shared mutable global state across invocations | `M301` |

Forbidden operations are rejected statically or at evaluation entry with a
sandbox diagnostic (`M301`–`M308`).

### Determinism guarantees

1. **Input-determined output.** Given the same source tokens and `BuildAssets`
   inputs, a meta function produces identical output on every build.
2. **Cacheable.** `MacroState.cache_get` / `cache_set` and the compiler's
   incremental cache key results on input fingerprints.
3. **Reproducible builds.** Compiling the same cog on different machines
   produces identical VBC output and proof metadata.
4. **Safe cog distribution.** Consumers can verify proof-carrying cogs without
   trusting the author's build host.

### `BuildAssets` — project-scoped read-only files

Loading version files, schemas, or static templates uses the `BuildAssets`
context:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{BuildAssets, CompileDiag, Hygiene};

meta fn embed_version() -> TokenStream
    using [BuildAssets, CompileDiag, Hygiene]
{
    match BuildAssets.load_text("VERSION") {
        Result.Ok(v) => quote { const VERSION: Text = ${lift(v.trim())}; },
        Result.Err(e) => {
            CompileDiag.emit_error(
                f"failed to read VERSION: {e.message()}",
                Hygiene.call_site(),
            );
            TokenStream.empty()
        }
    }
}
```

Rules enforced by `BuildAssets`:

- Paths are resolved relative to the project root or configured asset
  directories; absolute paths and `..` traversal are blocked (`M308`).
- Symlinks resolving outside the project root are rejected before reading.
- No write API exists; meta functions cannot mutate the filesystem.
- Asset reads integrate with dependency tracking (`MacroState.depend_on_file`).

## Meta async functions

`meta async fn` supports CPU-bound parallel compile-time work (for example
processing independent types or schemas concurrently):

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{TypeInfo, AstAccess};

meta async fn generate_all(names: List<Text>) -> TokenStream
    using [TypeInfo, AstAccess]
{
    let mut out = TokenStream.empty();
    for name in names {
        let part = generate_one(name).await;
        out = out.append(part);
    }
    out
}
```

Sandbox rules remain strictly enforced inside `meta async fn`: runtime I/O
contexts (`Http`, `FileSystem`, `Database`) are never in scope at compile time.

## The meta linter

Beyond hard sandbox checks, `MetaLinter`
(`crates/verum_compiler/src/meta/linter/`) statically analyses `meta fn` bodies
for security and safety hazards:

- **Security patterns (errors):** SQL injection, command injection, path
  traversal, dynamic code execution, unsafe memory access, hidden I/O, global
  mutation, and sensitive data exposure.
- **Safety and performance warnings:** unescaped string concatenation or
  formatting with external inputs, unchecked casts, possible compile-time
  panics (`panic` / `unwrap`), unbounded recursion or loops, runtime API
  access, non-deterministic operations, and high cyclomatic complexity.
- **Safety annotations:** a `meta fn` annotated `@safe` fails linting if any
  unsafe pattern is detected; an unannotated function with detected unsafe
  patterns is warned and auto-marked `@unsafe`.

See [Diagnostics](./error-codes) for the complete diagnostic catalogue.

## Compilation-time resource limits

Every meta invocation executes under explicit resource limits enforced by
`ResourceLimiter` (`crates/verum_compiler/src/meta/sandbox/resource_limits.rs`):

| Resource | Sandbox default | Restrictive profile | Permissive profile | Error code |
|----------|-----------------|---------------------|--------------------|------------|
| Loop iterations | `1_000_000` | `10_000` | `100_000_000` | `M304` |
| Recursion depth | `1_000` (`DEFAULT_RECURSION_LIMIT = 256` in `core.meta`) | `100` | `10_000` | `M303` |
| Memory allocation | `100 MB` (`DEFAULT_MEMORY_LIMIT = 64 MB` in `core.meta`) | `10 MB` | `1 GB` | `M302` |
| Execution timeout | `30_000 ms` (30 s) | `5_000 ms` (5 s) | `300_000 ms` (5 min) | `M305` |

A `meta fn` can inspect its active limits at compile time through `MetaRuntime`
(`MetaRuntime.recursion_limit()`, `iteration_limit()`, `memory_limit()`,
`timeout_ms()`) or per-stage through `StageInfo` (`stage_recursion_limit()`,
`stage_iteration_limit()`, `stage_memory_limit()`, `stage_timeout_ms()`).

When a macro approaches a resource budget, cache repeated sub-computations with
`MacroState.memo` / `MacroState.cache_set` rather than relying on higher
limits.

## Observability

Compile-time diagnostics emitted through `CompileDiag` surface directly in
`verum build`, `verum check`, and the LSP, and `MetaBench` exposes compile-time
timers and memory counters inside meta code. A dedicated CLI flag for dumping
expanded source (such as `--show-expansions`) is not currently implemented on
`verum build` or `verum check`.

## See also

- **[Macro kinds](./macro-kinds)** — derive, attribute, function-like, and
  declarative forms.
- **[Quote and hygiene](./quote-and-hygiene)** — `quote { ... }`, `QuoteBuilder`,
  and sets-of-scopes hygiene.
- **[Staging](./staging)** — N-stage quoting, `lift`, and cross-stage
  references.
- **[Token-stream API](./token-api)** — `TokenStream`, `Token`, `Literal`, and
  `MetaSpan`.
- **[Diagnostics](./error-codes)** — every `M0xx`–`M6xx`, `E0410`,
  `E0441`–`E0446`, and `W04xx` code emitted by the meta subsystem.
