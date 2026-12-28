---
sidebar_position: 1
title: FAQ
description: Answers to questions you asked before you installed.
---

# Frequently Asked Questions

## Quick Start {#quick-start}

Combine a refinement type (`MetricValue`), semantic collections (`List<T>`),
and default Tier 0 borrowed references (`&List<MetricValue>`) in a minimal
runnable example:

```verum
type MetricValue is Int { self >= 0 };

fn total_cost(items: &List<MetricValue>) -> Int {
    let mut sum = 0;
    for item in items {
        sum += *item;
    }
    sum
}

fn main() {
    let items: List<MetricValue> = List.from([10, 20, 12]);
    assert_eq(total_cost(&items), 42);
    print(f"faq ok: total={total_cost(&items)}");
}
```

## Language

### What is the current stability?

The documented core feature set is implemented and exercised by the
conformance suite: refinement types, dependent types, cubical HoTT, SMT
verification, VBC interpreter, and LLVM AOT all ship in a single `verum`
binary. Rough edges remain around newer features (cubical normalisation,
MLIR GPU). Expect early-adopter friction.

### How fast is it?

LLVM-AOT builds hold a **native-C parity bar (1×)** — a workload
running below parity is treated as a defect to close, not a range
to accept. The
[CBGR reference model](/docs/language/cbgr) carries a **< 15 ns**
design target for non-promoted Tier-0 dereferences — invisible
in most code and eliminated entirely (`0 ns`) where escape analysis
promotes references to `&checked T`.

### Can I use it for embedded / bare-metal work?

Yes. The standard library separates freestanding and minimal targets with
`@cfg(runtime = "embedded")` (stack-only, no heap) and
`@cfg(runtime = "none")` (no runtime, `core/sys/no_runtime.vr`); in
`verum.toml`, `[runtime]` configures runtime behaviour (`cbgr_mode`,
`async_scheduler`, `heap_policy`, etc.) rather than taking a string
`runtime = "..."` key — see
[Runtime tiers and profiles](/docs/architecture/runtime-tiers#axis-3-runtime-profiles)
for the exact profile matrix and current CLI selector limitations.
Generated AOT programs require direct syscalls on Linux/FreeBSD, libSystem
on macOS, kernel32/ntdll on Windows, and bare-metal facilities for embedded
targets. Native implementation gaps remain; consult the
[AOT no-libc status](/docs/architecture/no-libc-architecture)
before relying on an artifact for freestanding deployment. The host CLI
and interpreter have a separate clean-OS compatibility requirement and
may use libc.

### Does it have garbage collection?

No. CBGR is the memory model: unique ownership (`Heap<T>`),
atomically ref-counted sharing (`Shared<T>`), and borrowed references
(`&T`) that carry a generation counter checked on deref
(`< 15 ns` design target, or `0 ns` when promoted by escape analysis).
No GC pauses.

### What about async?

First-class: `async fn`, `.await`, work-stealing executor, async
channels, broadcast, and semaphores, structured concurrency via `nursery`,
and `select` as a keyword expression (alongside synchronous `Mutex` and
`RwLock` in `core.sync`). See
[async](/docs/stdlib/async).

### Does it work on Windows / macOS / Linux?

All three, plus WASM, embedded, and no-runtime. iOS and Android targets
are not yet supported.

---

## Verification

### Is this a theorem prover?

It is *capable of* theorem-prover-level proofs (see
[proofs](/docs/verification/proofs)), but you don't have to use that.
Most code uses [refinement types](/docs/language/refinement-types) +
`@verify(formal)`, which feels like "very strong type checking," not
"theorem proving."

### Do I have to prove everything?

No. Verification is a [spectrum](/docs/foundations/gradual-verification).
The `application` and `systems` profiles default to `runtime` (while the
`research` profile defaults to `formal` in `dev`/`test` and `certified`
in `release`, and `[verify].default_strategy` defaults to `"formal"`). You
opt into `@verify(static)`, `@verify(formal)`, or stronger only where it
matters.

### Which SMT solver does it use?

The language layer is backend-agnostic. The toolchain bundles solver
adapters behind the capability router — different theories
(LIA / bitvectors / arrays vs strings, nonlinear arithmetic, SyGuS,
finite-model-finding) route to different adapters; `@verify(thorough)`
cross-validates across them.
See [SMT routing](/docs/verification/smt-routing).

### What happens when the solver times out?

Default 10 s per obligation (`solver_timeout_ms = 10000`). On timeout, the
fallback retries with a different solver. Configurable in `verum.toml [verify]`
via `solver_timeout_ms` and named `[verify.profiles.<name>]` profiles
(selected with `--verify-profile <name>`; note that `[verify.modules.*]`
is parsed as forward-looking and is not yet wired into dispatch).

### Can I check proofs of an external library without re-verifying?

Yes — proof-carrying code. A VBC archive embeds `ProofCertificate`s
for its obligations; a consumer verifies the bundle offline without
running the full compiler. See
[proof → PCC](/docs/stdlib/proof#proof-carrying-code-pcc-vr).

---

## Types

### Do refinement types really have zero runtime cost?

Yes. Every refinement is erased after typechecking. The value is just
an `Int` (or whatever the base type is) at runtime.

### Can I use them for domain modelling?

That's the primary use:

```verum
type Port        is Int     { 1 <= self && self <= 65535 };
type AsciiToken  is Text    { self.len() > 0 && self.is_ascii() };
type NonEmpty<T> is List<T> { self.len() > 0 };
```

For full regular-expression formats such as email addresses, validate at
the boundary with `core.text.regex.Regex.new` and wrap the result in a
newtype. See [refinement patterns](/docs/cookbook/refinements).

### What's the difference between `List<T>` and `Vec<T>`?

There's no `Vec`. [Semantic honesty](/docs/foundations/semantic-honesty):
types describe meaning, not layout. `List<T>` is the ordered-
collection meaning. The default implementation is a contiguous
growable buffer; tomorrow's might be different — without source
changes.

### Can I still do unsafe low-level stuff?

Yes: `&unsafe T`, `*const T`, `*mut T`, `*volatile T`, `unsafe fn`,
`extern "C"` blocks. Used for FFI, memory-mapped I/O, allocator
implementations, and primitives inside `core.mem`.

---

## Tooling

### IDE support?

Full LSP 3.17. VS Code extension ([Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode)), Neovim config,
Emacs `lsp-mode` config in [Installation](/docs/getting-started/installation).
Features: real-time diagnostics with counter-examples, completion,
inlay type hints, CBGR reference-tier hints, refinement hints, quick
fixes.

### Debugger?

`verum dap` implements the Debug Adapter Protocol. Works with any
DAP-compatible front-end (VS Code, nvim-dap, IntelliJ).

### Package registry?

`verum package publish`, `search`, and `install` use the project's
`[registry].index` URL. The registry service and complete publication-to-build
workflow are under development. Source publication accepts versioned registry
dependencies; local and Git dependencies must be replaced explicitly before
publishing. The CLI manifest rejects IPFS dependency fields. See
[Cog packages](/docs/tooling/cog-packages) for supported commands and limitations.

### Can I write one binary that calls out to C?

Yes. `extern "C"` block with a boundary contract (preconditions,
memory effects, thread safety, ownership transfer, error protocol).
See [FFI](/docs/language/ffi).

### Where's `cargo add`?

`verum deps add <dep>`. Full toolchain commands: see
[CLI reference](/docs/reference/cli-commands).

---

## Learning

### Where do I start?

1. [Installation](/docs/getting-started/installation) (`curl ... | sh`).
2. [Hello, World](/docs/getting-started/hello-world) (5 minutes).
3. [Language tour](/docs/getting-started/tour) (10 minutes).
4. Pick a [cookbook recipe](/docs/cookbook) that looks like your task.
5. Read [philosophy](/docs/foundations/principles) when you want to
   understand *why*.

### I know Rust / TypeScript / Go. Where's the quick-reference table?

- [From Rust](/docs/migrating/from-rust)
- [From TypeScript](/docs/migrating/from-typescript)
- [From Go](/docs/migrating/from-go)

### What's the recommended study order for the advanced features?

1. **Refinement types** — used everywhere; start there.
2. **Context system** — `using [...]` replaces globals.
3. **Structured concurrency** — `nursery`, `select`.
4. **Three-tier references** — CBGR is invisible at first; when
   performance matters, promote to `&checked T`.
5. **`@verify(formal)`** — annotate one critical function; see what the
   solver tells you.
6. **Dependent types / cubical** — reach for these when you have a
   concrete reason.

---

## Design

### Why no `null`?

Because nullable-by-default leads to billion-dollar mistakes.
`Maybe<T>` makes absence an explicit case that the compiler forces
you to handle.

### Why three reference tiers?

Because one tier either pays the check always (`< 15 ns` design target —
small, but not free in a hot loop) or zero always (too unsafe for default).
Escape analysis
automatically promotes `&T` to `&checked T` when provably safe; you
keep the ergonomics, the compiler does the work.

### Why `@` not `!` for macros?

Because `!` is reserved for logical NOT and the never type, Verum uses the
`@` prefix uniformly for compile-time constructs (`@derive`, `@cfg`,
`@verify`, and user-defined macros such as `@sql_query`), while built-in
operations like `print(...)` and `assert(...)` are ordinary functions and
`f"..."` is a format literal.

### Why name the package manager `cog`?

Because "package" is overloaded, "crate" is taken, and a **cog** is
a thing that meshes with others to drive larger machinery. The
metaphor earned its keep.

### Why Latin?

*Verum* means "truth." The language is built around making program
truths mechanically checkable. And it's the shortest distinctive
name we could find.

---

## See also

- **[Troubleshooting](/docs/guides/troubleshooting)** — when things
  go wrong.
- **[Best practices](/docs/guides/best-practices)** — how experienced
  users structure code.
- **[Philosophy](/docs/foundations/principles)** — the design rationale.
