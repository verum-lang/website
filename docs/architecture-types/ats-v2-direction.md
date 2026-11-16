---
sidebar_position: 90
title: "ATS-V-2 — Inference-First (accepted design)"
description: "The accepted successor design: computed Shapes, pinned intent, a two-direction judgment, and physical enforcement — with the first pieces already shipping."
---

# ATS-V-2 — Inference-First

ATS-V-1, documented across this section, is a *declarative* system:
the author writes `@arch_module(...)`, the compiler audits the claim.
Its own history shows the failure mode that direction invites — an
annotation layer that is not continuously enforced accumulates
confident falsehood (see the update note in the
[Architecture-as-Types blog post](/blog/architecture-as-types)).

ATS-V-2 is the accepted successor design. The direction of truth
inverts, and the first pieces are **already shipping**.

## The two-layer law

1. **Inferred Shape.** The compiler gathers capability facts for recognized operations and propagates them through resolved calls, including mutually recursive helpers. A compilation session can supply summaries for previously compiled modules. A single-file query lists mounted callees it could not resolve. A higher-order summary can retain an open row for a callback until its caller supplies an argument.
2. **Pinned Shape.** A module can constrain required capabilities with `requires`. The comparison identifies inferred capabilities outside that constraint. When all tracked edges and row variables are resolved, it can also identify declared rights absent from the extracted facts. An omitted `requires` does not constrain this surface; `requires: []` explicitly permits no required capabilities. `exposes` independently declares the offered surface and does not grant permission to exercise those capabilities in the body.

Each fact carries its provenance. A computed fact comes from the analysis. A cited fact relies on a declared bound. A citation encountered anywhere in a recursive call chain propagates to the callers that depend on it. An absent callback argument keeps its row open. To close a callback as pure, its actual argument must supply an empty row.

## Bounded seams

* **Protocols declare `@max_shape(...)`** — the upper bound of their
  implementations. A call through a protocol-typed parameter
  contributes the bound as a cited fact and keeps the caller's
  summary closed. Erasure does not launder: storing into a
  protocol-typed slot is judged by the same bound.
* **Extern/FFI** is never inferred across the horizon: it carries a
  mandatory pin, cited, on the author's authority.

## Physical enforcement (design, landing next)

Declared surfaces compile into enforcement: process-level syscall
filters derived from the Shape (Verum owns its entire syscall
surface, which makes this uniquely cheap), with an honestly-scoped
boundary — filters only narrow, so *widening rights is a process
rebirth, never a mutation of a standing filter*. Cross-domain value
flow is checked statically: a payload carrying rights the destination
domain does not allow is a compile-time diagnostic ("this right dies
at the boundary"), not a runtime surprise kill.

## What ships today

* `verum arch query --at FILE [--json]` — the inferred surface, the
  pin, per-atom provenance and per-function summaries. In JSON,
  `comparison` distinguishes `unpinned`, `partial`, `ground_match` and
  `ground_difference`. A partial result retains known escalations and leaves
  `dead_rights` null. `pinned` reports the authored `requires` constraint;
  `pinned_exposes` reports `exposes` separately. In both fields, `null` means
  omitted and `[]` means explicitly empty. Metadata alone does not create an
  empty constraint. Invalid declarations fail the query. A ground match compares
  the extracted facts with the requirement constraint; it does not establish
  behavioral equivalence or verify the exposed surface.
* Transitive, cross-module inference in the compiler phase feeding
  the same AP-001 machinery this section documents.
* Protocol `@max_shape` declarations, parsed and enforced at seams.

The full formal treatment (row algebra, generalisation rule,
domain-flow law, fixpoint) lives in the language repository's design
documents; this page tracks what is user-visible.
