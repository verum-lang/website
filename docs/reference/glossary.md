---
sidebar_position: 7
title: Glossary
description: "Verum documentation: Glossary."
---

# Glossary

Terms that appear throughout the Verum documentation, with precise
meanings.

## Quick Start {#quick-start}

See four foundational Verum terms together in one runnable snippet: a refinement
type (`Score`), a sum type (`Outcome`), pattern testing (`is`), and a pure
evaluator:

```verum
type Score is Int { 0 <= self && self <= 100 };

type Outcome is Pass(Score) | Retry;

fn evaluate(raw: Score) -> Outcome {
    if raw >= 60 { Outcome.Pass(raw) } else { Outcome.Retry }
}

fn main() {
    let s: Score = 88;
    assert(evaluate(s) is Outcome.Pass(_));
    let low: Score = 40;
    assert(evaluate(low) is Outcome.Retry);
    print(f"glossary ok: score={s}");
}
```

## A

**Affine type** — A type whose values may be used at most once; the
compiler forbids duplication but allows discarding. Declared with
`type affine T is ...`.

**AOT** — Ahead-of-Time compilation. Verum's LLVM backend that produces
native binaries. Tier 1 of the two-tier execution model.

**Aliasing** — Multiple references to the same value. Verum's rules:
any number of immutable (`&T`), or exactly one mutable (`&mut T`).

**Attribute** — A compile-time annotation written with `@` prefix, such
as `@derive(Clone)` or `@verify(formal)`.

## C

**Capability** — (1) In the context system, a declared runtime dependency or
permission (such as `Database` or `Database with [Read]`) provided via
`provide` and requested via `using [...]`. (2) In CBGR, one of eight bits
indicating a reference's allowed operations (`READ`, `WRITE`, `EXECUTE`,
`DELEGATE`, `REVOKE`, `BORROWED`, `MUTABLE`, `NO_ESCAPE`), subject to
monotonic attenuation.

**CBGR** — Capability-Based Generational References. Verum's default
memory safety mechanism, targeting `< 15 ns` runtime check overhead per
dereference.

**Cog** — A Verum package. Distributable archive containing VBC,
metadata, and optional proof certificates.

**Computational property** — A compile-time side-effect classification
inferred by the type checker (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`,
`Divergent`) with zero runtime overhead. Distinct from runtime contexts
(`using [...]`); Verum does not have algebraic effects.

**Context** — A declared runtime dependency interface requested via
`using [...]` and provided via `provide`. Replaces globals and
thread-locals.

**Contract** — A function or loop specification: `requires`, `ensures`
(or `where ensures`), loop `invariant`, and `decreases`.

**Cubical** — Cubical type theory. Verum's foundation for path types
and higher-inductive types with computational univalence.

## D

**Dependent type** — A type that depends on a value. Π-types (function
types whose return depends on an argument), Σ-types (pairs whose
second depends on the first), path types.

**Derive** — Automatic generation of protocol implementations via
`@derive(P)`.

## E

**Epoch** — An additional version checked against allocation metadata in
CBGR reference snapshots. Epochs advance through explicit operations, not a
periodic clock. Allocation-generation exhaustion is handled separately. See
[Memory management](/docs/stdlib/mem).

**Escape analysis** — Compile-time inference of whether a reference can
outlive the scope that produced it. Used to promote `&T` to `&checked T`.

**Execution mode** — Interpreter (direct VBC interpretation,
instant startup) or AOT (VBC lowered through LLVM for CPU, or
MLIR for `@device(gpu)` code). Verum does not have a JIT tier.
See **[Runtime tiers](/docs/architecture/runtime-tiers)**.

**Execution tier** — One of Verum's two compilation and execution tiers:
**Tier 0** (direct VBC bytecode interpreter) and **Tier 1** (LLVM AOT
native binary compilation). Independent of reference tier. See
**[Runtime tiers](/docs/architecture/runtime-tiers)**.

## F

**FatRef** — 32-byte reference for unsized types (slices, `dyn`).

**FFI** — Foreign Function Interface. Contract-bearing `ffi Name { ... }`
blocks and `@extern(...)` declarations supporting `"C"`, `"stdcall"`,
`"fastcall"`, `"sysv64"`, `"system"`, `"interrupt"`, and `"naked"` calling
conventions. See **[Language → FFI](/docs/language/ffi)**.

## G

**Generation** — A 32-bit counter in an allocation's CBGR header,
incremented on free. A reference with a stale generation is rejected.

**Generic** — A type or function parameterised by types, const values,
lifetimes, kinds, or contexts.

## H

**HIT** — Higher-Inductive Type. A sum type with path constructors —
i.e., constructors that produce equalities, not just values.

**HoTT** — Homotopy Type Theory. The family of type theories in which
path types and univalence are first-class. Verum implements a cubical
fragment.

## I

**Incremental compilation** — Re-compiling only the functions whose
source or dependencies changed. Verum's default mode.

**Invariant** — A property that holds at every iteration of a loop,
stated with `invariant` clause.

**`is`** — Reserved keyword. Used in `type T is ...` and as a pattern /
type-test operator.

## L

**Linear type** — A type whose values must be used exactly once.
Stronger than affine.

**LSP** — Language Server Protocol. `verum lsp` implements LSP 3.17.

## M

**Meta function** — `meta fn` — a function that runs at compile time.

**Module** — A `.vr` file or a directory with `mod.vr`. Imported with
`mount`.

## N

**Nursery** — A structured-concurrency scope. Owns a set of tasks; does
not return until they are all joined or cancelled.

## O

**Obligation** — A proof requirement generated by the verifier, such
as "prove `xs[i]` is in bounds" or "prove the postcondition holds."

**Orphan rule** — Cross-cog protocol-implementation coherence: an
`implement P for T` is valid only if `P` or `T` is from the defining
cog.

## P

**Path type** — `Path<A>(a, b)` — a proof that `a` and `b` are equal
in type `A`, treated as data that can be transported.

**Portfolio (verification)** — Running multiple solver adapters in parallel on
the same obligation and cross-validating.

**Protocol** — Verum's name for what other languages call a trait
or interface. Declared as `type P is protocol { ... };`.

## R

**Reference tier** — One of Verum's three CBGR reference-safety tiers:
**Tier 0** (`&T` / `&mut T`, default managed CBGR reference with `< 15 ns`
validation target), **Tier 1** (`&checked T` / `&checked mut T`,
compiler-proven escape-safe reference with `0 ns` runtime check), and
**Tier 2** (`&unsafe T` / `&unsafe mut T`, unchecked reference with `0 ns`
overhead requiring a manual safety proof). Independent of execution tier.

**Refinement type** — A type plus a predicate that every value must
satisfy: `Int { self > 0 }`.

**Refinement reflection** — Extending the refinement vocabulary by
making pure user predicates available as SMT definitions.

## S

**Semantic honesty** — Verum's rule that type names describe meaning,
not implementation: `List` (not `Vec`), `Text` (not `String`).

**SMT** — Satisfiability Modulo Theories. The class of solvers Verum's
verification backend dispatches to. Language-level Verum does not commit
to a specific SMT solver; the implementation dispatches obligations to
solver adapters behind the capability router.

**SSA** — Static single assignment form. Used by CBGR analysis.

**Structured concurrency** — Concurrency organised into lexical scopes
(nurseries) that own their tasks' lifetimes.

## T

**Task** — A unit of async execution. Spawned with `spawn`; joined via
a `JoinHandle`.

**Theorem** — A proved statement declared with the `theorem` keyword.

**Theory interop** — `core.theory_interop`, the research-facing
stdlib module that organises formally-represented theories as
objects in an ∞-topos, translates between them via Kan
extensions, and audits coherence via descent conditions.

**ThinRef** — 16-byte reference for sized types.

**Tier** — See "Execution tier" and "Reference tier."

**Transport** — Moving a value along a type-level path. Key operation
in cubical type theory.

## U

**Univalence** — The axiom "type equivalence is type equality." Verum
implements it computationally in its cubical fragment.

## V

**V-LLSI** — Verum Low-Level System Interface. Zero-FFI kernel layer.

**VBC** — Verum ByteCode. The compiler's unified intermediate
representation. Every tier runs on VBC.

**VCS** — Verum Conformance Suite. The comprehensive language test
suite at `vcs/`.

