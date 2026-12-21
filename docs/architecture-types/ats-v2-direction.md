---
sidebar_position: 90
title: "ATS-V-2 — Inference-First Architecture"
description: "Inference-first architectural typing: computed capability rows, pinned intent, two-direction judgment, bounded protocol seams, and the verum arch query contract."
---

# ATS-V-2 — Inference-First

ATS-V-1, documented across this section, is a *declarative* system:
the author writes `@arch_module(...)`, and the compiler audits the
declared claim. Experience with declarative annotations shows the
failure mode that direction invites — an annotation layer that is not
continuously compared against actual code accumulates confident
falsehood (see the update note in the
[Architecture-as-Types blog post](/blog/architecture-as-types)).

ATS-V-2 inverts the direction of truth: the compiler infers capability
facts directly from the code first, and compares those inferred facts
against any authored `@arch_module(...)` pin.

## The two-layer law

1. **Inferred Shape.** The compiler gathers capability facts for recognized
   operations and propagates them through resolved calls, including mutually
   recursive helpers. A compilation session can supply summaries for
   previously compiled modules. A single-file query lists mounted callees it
   could not resolve. A higher-order summary can retain an open row for a
   callback until its caller supplies an argument.
2. **Pinned Shape.** A module can constrain required capabilities with
   `requires`. The comparison identifies inferred capabilities outside that
   constraint (`escalations`). When all tracked edges and row variables are
   resolved, it also identifies declared rights absent from the extracted
   facts (`dead_rights`). An omitted `requires` does not constrain this
   surface; `requires: []` explicitly permits no required capabilities.
   `exposes` independently declares the offered surface and does not grant
   permission to exercise those capabilities in the body.

Each fact carries its provenance. A `computed` fact comes directly from
body analysis. A `cited` fact relies on a declared bound (for example, a
protocol `@max_shape` or FFI annotation). A citation encountered anywhere
in a recursive call chain propagates to the callers that depend on it. An
absent callback argument keeps its row open; to close a callback as pure,
its actual argument must supply an empty row.

## Bounded seams

- **Protocols declare `@max_shape(...)`** — the upper bound of their
  implementations (for example,
  `@max_shape(requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])`).
  A call through a protocol-typed parameter contributes the bound as a
  cited fact and keeps the caller's summary closed. Erasure does not
  launder capabilities: storing into a protocol-typed slot is judged by
  the same bound.
- **Extern / FFI** is never inferred across the foreign boundary: it
  carries a mandatory pin, recorded as `cited` on the author's authority.

## Process-level enforcement boundary

A further design goal for ATS-V-2 is compiling declared capability shapes
into OS-level enforcement — process syscall filters derived from the
Shape, paired with static cross-domain value-flow checking that rejects
payloads carrying rights disallowed by the destination domain at compile
time. Because OS syscall filters only narrow, widening rights requires a
new process boundary rather than mutating a standing filter.

**Current limitation:** process-level syscall filter emission and
cross-domain capability flow enforcement are design specifications and are
not yet emitted by the compiler. Static inference, protocol `@max_shape`
seams, and `verum arch query` comparison are the implemented surface.

## Current query and inference surface {#what-ships-today}

- **`verum arch query --at FILE [--json]`** — reports the inferred
  capability surface, the authored pin, per-atom provenance (`computed` or
  `cited: <source>`), per-function summaries (`function`, `atoms`,
  `open_over`), and `unresolved_calls`. In JSON output:
  - `comparison` distinguishes `unpinned`, `partial`, `ground_match`, and
    `ground_difference`.
  - A `partial` result retains known `escalations` and leaves `dead_rights`
    `null` (open rows or unresolved calls prevent claiming a right is dead).
  - `pinned` reports the authored `requires` constraint; `pinned_exposes`
    reports `exposes` separately. In both fields, `null` means omitted and
    `[]` means explicitly empty. Non-capability metadata alone does not
    create an empty constraint.
  - Invalid `@arch_module(...)` declarations fail the query.
  - A `ground_match` compares extracted capability facts with the `requires`
    constraint; it does not establish behavioral equivalence or verify the
    `exposes` surface.
- **Transitive, cross-module inference** in the compiler's ATS-V phase
  (`crates/verum_compiler/src/pipeline/ats_v_phase.rs`), feeding the same
  `ATS-V-AP-001` (`CapabilityEscalation`) diagnostics documented across this
  section.
- **Protocol `@max_shape` declarations**, collected per module into the
  compiler session and enforced across protocol-typed call seams.
