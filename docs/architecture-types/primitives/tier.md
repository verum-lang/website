---
sidebar_position: 7
title: "Tier — execution placement"
description: "The Tier primitive: where a cog's code runs (Interp, Aot, Gpu, Check, MultiTier). Tier mismatches without explicit bridges trigger AP-004."
slug: /docs/architecture-types/primitives/tier
---

# Tier — execution placement

A **tier** in ATS-V is the execution placement of a cog's code:
where does the runtime actually run the bytecode? Verum's
execution model carries multiple tiers that share VBC
bytecode as the canonical IR while differing in compilation and
dispatch:

```verum
public type Tier is
    | Interp
    | Aot
    | Gpu
    | Check
    | MultiTier(List<Tier>);
```

Five variants:

- **Interp** — Tier 0 interpreter. Instant startup, no compilation.
- **Aot** — Tier 1 ahead-of-time native binary via LLVM.
- **Gpu** — GPU-targeted compilation via the GPU lowering backend.
- **Check** — type-checking and static analysis only; no executable code emitted.
- **MultiTier(...)** — code that targets multiple listed tiers simultaneously.

A cog declares its tier via `@arch_module(at_tier: Tier.Aot)`.
Incompatible tier compositions and cross-tier calls trigger
[`AP-004 TierMixing`](../anti-patterns/classical.md#ap-004).

:::note{title="Cross-side alignment"}
The check-only variant is spelled `Tier.Check` in both
`core.architecture.types.Tier` and `verum_kernel::arch::Tier::Check`,
and parsed by `verum_kernel::arch_parse::parse_tier`. Any unrecognized variant name
fails parsing with `ArchParseError.UnknownVariant`. See the
[cross-side pin test](../cross-side-pin.md) for the alignment
discipline.
:::

## 1. The execution-tier landscape

Verum's runtime paths share VBC bytecode as the canonical
intermediate representation:

```text
   .vr source
        ↓
     parse → typecheck → ATS-V → verify
        ↓
     VBC bytecode (canonical IR)
        ↓
   ┌────┴────┬─────────┬──────────┐
   │         │         │          │
   ▼         ▼         ▼          ▼
 Interp    Aot       Gpu        Check
 (tier 0)  (tier 1)  (GPU)      (no exec)
```

The bytecode representation is shared while dispatch, startup latency,
and runtime characteristics differ by backend. See
[Runtime Tiers and Profiles](../../architecture/runtime-tiers.md) for
current backend execution boundaries and known interpreter/AOT parity
gaps.

## 2. `Tier.Interp` — the interpreter

The Tier-0 interpreter executes VBC bytecode directly:

- **Startup:** immediate, without an LLVM compilation step.
- **Steady-state speed:** interpreter throughput, suited to interactive work.
- **Use cases:** development iteration, REPL, scripts, and fast feedback loops.

Cogs declared `Tier.Interp` communicate interpretive execution as their
architectural placement.

## 3. `Tier.Aot` — the AOT compiler

The Tier-1 path lowers VBC bytecode to LLVM IR and emits a
native binary:

- **Startup:** ahead-of-time LLVM compilation, amortized by incremental builds.
- **Steady-state speed:** native-C parity target (1× bar).
- **Use cases:** production binaries, long-running services,
  and performance-sensitive code.

Unannotated cogs default to `Tier.MultiTier([Tier.Interp, Tier.Aot])`
(matching `shape_default_for_unannotated()`), while production modules
that must never fall back to interpretive execution pin `Tier.Aot`
explicitly. The AOT runtime must obey the
[no-libc contract](/docs/architecture/no-libc-architecture):
direct syscalls on Linux/FreeBSD, `libSystem` on macOS, `kernel32`/`ntdll`
on Windows, and bare-metal facilities on embedded targets. Selecting
`Tier.Aot` does not prove conformance by itself: runtime and linker
gaps remain, and the resulting artifact needs inspection.

## 4. `Tier.Gpu` — GPU lowering

The GPU tier designates GPU-targeted compilation and execution:

- **Startup:** GPU backend compilation time.
- **Steady-state:** parallel, vectorized, GPU-native execution.
- **Use cases:** tensor operations, parallel simulations, and
  data-parallel workloads.

The GPU tier supports a subset of VBC operations. In the Tier-0
interpreter, `GpuSubOpcode::Launch` and `GpuSubOpcode::LaunchCooperative`
act as CPU-fallback stubs returning `0`, `GpuSubOpcode::LaunchMultiDevice`
runs a CPU thread simulator, and unknown GPU sub-opcodes return
`NotImplemented`; native GPU workloads compile through the AOT/GPU
backend path (`verum run --aot --gpu` or `verum build`).

## 5. `Tier.Check` — abstract-interpretation only

The Check tier checks the cog statically without emitting executable
code. Used for:

- Specification cogs whose role is to document an interface or theory.
- Stub cogs awaiting runtime implementation.
- Static verification scaffolding that never runs at runtime.

A `Tier.Check` cog is admissible at check and audit time but produces
no runtime artifact. Because `tier_compatible_with(Tier.Check, other)`
returns `false` for every executable tier (`Interp`, `Aot`, `Gpu`),
composing a `Tier.Check` cog with an executable cog triggers `AP-004`.

## 6. `Tier.MultiTier([...])` — multi-tier targets

A cog that legitimately targets multiple tiers — for example, a
math library used both at Tier-0 (for REPL evaluation) and
Tier-1 (for production) — declares `Tier.MultiTier([Tier.Interp,
Tier.Aot])`.

Under `tier_compatible_with` (and kernel
`verum_kernel::arch::Tier::compatible_with`),
a `MultiTier` cog composes directly with any cog whose tier appears in
its allowed list without triggering `AP-004`. When two `MultiTier`
shapes compose under `A ⊗ B`, their allowed tier lists intersect.

## 7. The tier-mixing check

`AP-004 TierMixing` (`ATS-V-AP-004`) fires when a cog at tier `T1`
depends on or composes with a cog at an incompatible tier `T2` (that is,
`!tier_compatible_with(T1, T2)`):

```verum
@arch_module(at_tier: Tier.Aot)
module my_app.production;

mount my_app.repl_helpers;

fn process(tx: Text) -> () {
    repl_helpers.dump(tx);    // triggers AP-004 when repl_helpers is Tier.Interp
}
```

When `AP-004` fires, resolve the mismatch by:

1. Removing the cross-tier dependency (production code should not depend
   on interpreter-only helpers).
2. Promoting the called cog to `Tier.MultiTier([Tier.Interp, Tier.Aot])`
   when both tiers are genuinely supported.
3. Documenting an explicit bridge boundary with `@bridge_tier(...)`
   (see §8 below regarding current compiler wiring).

## 8. The `@bridge_tier(...)` attribute

When a cross-tier boundary is intentional, Verum recognizes the typed
attribute `@bridge_tier(from: ..., to: ...)`:

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump(tx: Text) -> () {
    print(tx);
}
```

The attribute parser (`verum_kernel::arch_parse::parse_bridge_tier`)
validates both required named arguments (`from` and `to`) against `Tier`
and produces a `verum_kernel::arch::BridgeTier` value (currently
exercised in kernel unit tests with no compiler or CLI callers yet).

:::caution{title="Current limitation"}
`parse_bridge_tier` is not yet wired into the compiler or CLI driver,
the compiler does not automatically synthesize a runtime
AOT-to-interpreter transition thunk at the call site, and
`check_tier_mixing` checks `verum_kernel::arch::Tier::compatible_with`
over declared module shapes and resolved peer `callee_tiers` without
consulting `@bridge_tier(...)`. For code shared across interpreter and
native builds, prefer `Tier.MultiTier([Tier.Interp, Tier.Aot])`.
:::

## 9. Tier and CVE Lifecycle interaction

`Tier.Check` emits no executable code, whereas `Lifecycle.Theorem(...)`
commits to full CVE+ closure across all three axes — Constructive (`C`),
Verifiable (`V`), and Executable (`E`).

Two independent checks enforce this boundary:

- **`AP-004 TierMixing`:** `Tier.Check` is incompatible with `Tier.Interp`,
  `Tier.Aot`, and `Tier.Gpu`, preventing a check-only specification module
  from silently entering an executable composition.
- **`AP-010 CveIncomplete` (`check_theorem_cve_required_v`):** any cog
  declaring `Lifecycle.Theorem(...)` must supply all three CVE axes
  (`constructive`, `verifiable_strategy`, and `executable`) regardless
  of the `strict` flag.

A check-only specification module without an executable artifact
therefore uses `Lifecycle.Definition` or `Lifecycle.Postulate(...)`:

```verum
@arch_module(
    at_tier:   Tier.Check,
    lifecycle: Lifecycle.Definition,
)
module my_app.spec_only;
```

## 10. Tier and Foundation orthogonality

Tier and [Foundation](./foundation.md) are orthogonal — every
combination is admissible:

| Foundation | Tier | Typical use |
|------------|------|-------------|
| ZfcTwoInacc | Aot | Production code |
| ZfcTwoInacc | Interp | Development scripts |
| Hott | Check | Theorem-only research |
| Cic | Aot | Verified production code |
| Cubical | Interp | Cubical-evaluator REPL |

The compatibility tables for Foundation and Tier are
independent. A cog at `(Foundation.Hott, Tier.Aot)` is
subject to HoTT's AOT extraction restrictions (the constructive
fragment supports extraction). The generated AOT runtime's no-libc contract is an
additional implementation and artifact requirement; type checking
alone does not prove that the linked output satisfies it.

## 11. Cross-references

- [Stratum primitive](./stratum.md) — the logical-admissibility
  stratum enforced by `AP-011 AbsoluteBoundaryAttempt` (and
  `CorpusInvariant.NoLAbsClaim`).
- [Lifecycle primitive](./lifecycle.md) — the CVE 7-symbol
  taxonomy that interacts with Tier.
- [Foundation primitive](./foundation.md) — the meta-theoretic
  profile orthogonal to Tier.
- [Anti-pattern AP-004 TierMixing](../anti-patterns/classical.md#ap-004).
- [Architecture → runtime tiers](../../architecture/runtime-tiers.md)
  — implementation-level details of each tier.
- [Architecture → VBC bytecode](../../architecture/vbc-bytecode.md)
  — the shared IR.
