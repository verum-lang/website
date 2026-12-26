---
sidebar_position: 10
title: "Three orthogonal axes — Capability, Property, Context"
description: "Why Verum carries three independent dimensions of static tracking, what each tracks, and why merging them is a category error."
slug: /docs/architecture-types/orthogonality
---

# Three orthogonal axes — Capability, Property, Context

A common misreading of Verum: *"capabilities, properties, and the
context system all describe what a function does — surely they're
the same thing in three syntaxes?"* They are not. The three are
**orthogonal**: each tracks a different aspect, runs at a different
phase, costs a different amount, and fails for a different reason.
Conflating them is a category error that leaves codebases
under-specified in subtle ways.

This page explains, with examples, why Verum keeps the three
distinct, how they cooperate, and what kind of bug each one
catches that the others cannot.

## 1. The three axes — at a glance

| Axis | Where it lives | What it tracks | Phase | Cost | Failure mode |
|------|----------------|----------------|-------|------|--------------|
| **Capability** | `@arch_module(exposes: [...], requires: [...])` | What the cog is *permitted* to do | compile-time architectural | 0 ns | `ATS-V-AP-001 CapabilityEscalation` — body exercises a capability beyond its explicit `requires` constraint |
| **Property** | `PropertySet` carried on function types (`pure fn` checks) | What the function's *body* actually does | compile-time function-type | 0 ns | `E503` — a `pure fn` invokes an `IO`, `Async`, `Mutates`, `FFI`, or `Spawns` operation |
| **Context** | `using [Database, Logger]` clause on `fn` | Which providers the runtime must inject *now* | compile-time DI signature; runtime lookup | ~5–30 ns | `E600` / `E613` — missing `provide` at call site or undeclared context in `using [...]` |

Three axes, three phases, three failure surfaces — chosen because
they correspond to three different *engineering questions* a
reviewer asks of a function:

- *"Is this allowed in this part of the system?"* — capability.
- *"What does this function actually compute?"* — property.
- *"What does this function need at the moment of call?"* —
  context.

A single mechanism cannot answer all three without losing
precision in at least two of them.

## 2. The orthogonality, demonstrated

Consider four functions, each carrying different combinations of
the three axes:

### 2.1 Pure arithmetic — none of the three

```verum
pure fn square(x: Int) -> Int { x * x }
```

- **Capability:** none — pure computation.
- **Property:** `{Pure}` — no I/O, async, mutation, or external reads/writes.
- **Context:** none — no providers needed.

The simplest possible function. All three axes are at zero. The
type checker confirms each separately; none is implied by the
others.

### 2.2 Logging — property + context, cog-level capability

```verum
fn log_result(x: Int) -> Int
    using [Logger]
{
    Logger.info(f"got {x}");
    x
}
```

- **Capability:** the *cog* declares
  `Capability.Read(ResourceTag.Logger)` (or the canonical custom
  capability spelled `Capability.Custom("logger")` inside
  `@arch_module(...)`, corresponding to the Verum variant
  `Capability.CustomCapability("logger")` in
  `core.architecture.types.Capability`) in its `requires` when
  pinning its architectural capability surface. The function itself
  does not introduce a new architectural declaration.
- **Property:** `{IO}` — the body performs I/O via `Logger`.
- **Context:** `using [Logger]` — the runtime must inject a
  `Logger` provider.

A function that *uses* a context carries a runtime DI requirement
while the cog separately pins architectural capabilities. A
function that has a computational property does not necessarily
require a context (e.g., `{IO}` caused by direct file operations
without any context provider).

### 2.3 Direct file write — capability + property, no context

```verum
mount core.io.file.write_bytes;
mount core.io.protocols.IoResult;

fn dump_to_disk(data: &[Byte]) -> IoResult<()> {
    write_bytes(&"/tmp/dump", data)
}
```

- **Capability:** the cog's architectural pin accounts for
  `Capability.Write(ResourceTag.File("/tmp/dump"))`.
- **Property:** `{IO, Fallible}` — the body performs file I/O
  that may fail.
- **Context:** none — `write_bytes` is a free function in
  `core.io.file`, not a provider drawn from `using [...]`.

Capabilities and properties move together here, while contexts do
not. The function reaches the file through a stateless library
layer; the runtime context list is empty.

### 2.4 The full triple — gRPC outbound + DI + property

```verum
async fn fetch_score(user: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Tracer]
{
    let span = Tracer.start_span("fetch_score");
    Logger.info(f"checking user {user}");
    let result = FraudClient.score(user).await;
    Tracer.end_span(span);
    result
}
```

- **Capability:** the cog pins
  `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)`
  (for outbound gRPC), `Capability.Read(ResourceTag.Logger)`, and
  `Capability.Custom("tracing")` in `@arch_module(...)`
  (represented as `Capability.CustomCapability("tracing")` on the
  Verum `Capability` enum and registered in
  `core.architecture.capability_ontology`).
- **Property:** `{Async, Fallible, IO}`.
- **Context:** `using [FraudClient, Logger, Tracer]`.

All three axes are non-trivial. Each one catches a different
class of bug:

- *Capability* catches: the cog pins `requires` without permitting
  outbound gRPC, yet the body exercises it — `ATS-V-AP-001`.
- *Property* catches: a `pure fn` invokes `fetch_score` —
  computational-property error (`E503`).
- *Context* catches: the call site does not `provide` a
  `FraudClient` — context check error (`E600`).

Removing any one axis would silently allow one of these bug
classes to slip through.

## 3. Why not unify them?

A natural design instinct is "this looks redundant; let's collapse
all three into one mechanism". The reasons against:

### 3.1 Different abstraction levels

- **Capability** lives at the *cog* level — a static
  architectural fact about the unit of compilation.
- **Property** lives at the *function* level — a static fact
  about a particular function's body and callees.
- **Context** lives at the *call* level — a dynamic dependency
  resolved per call through `provide` scopes.

Each is meaningful at a different scope. A single axis at any one
of these scopes loses information at the others.

### 3.2 Different audiences

- Capability speaks to the **architect/auditor**: "what may this
  cog do?"
- Property speaks to the **caller**: "what should I expect when I
  invoke this?"
- Context speaks to the **runtime/operator**: "what providers
  must I wire up?"

A unified mechanism would force every audience to sift through
information addressed to the others.

### 3.3 Different cost profiles

- Capability and Property checks are pure compile-time;
  zero-cost.
- Context resolution is runtime — provider lookup costs ~5–30 ns
  per call.

Promoting context to the architectural level (capability) loses
its dynamic dispatch; demoting capability to runtime loses
compile-time enforcement. The cost asymmetry forces the split.

### 3.4 Different failure recoveries

- A capability failure is an *architectural* defect — the cog's
  actual calls exceed its declared `requires` pin.
- A property mismatch is a *function-contract* error — a `pure fn`
  violates its purity bound.
- A context-resolution failure is a *wiring* error — the enclosing
  scope did not `provide` the required dependency.

Each error category requires a different remediation discipline.

## 4. How they cooperate — the implication chain

The three axes are independent in failure but related in
sufficiency:

```text
context     →  capability   :  using [Database] motivates pinning Read(Database) in requires
property    →  capability   :  body's {IO} / Reads(Network) / Writes(FileSystem) reflects cog I/O
capability  ↛  property     :  declaring a capability does NOT imply every function body uses it
property    ↛  context      :  body's {IO} does NOT imply context-driven DI
```

How the compiler checks the boundary today:

- Row-based capability inference (`phase_ats_v` and
  `verum arch query`) extracts capability atoms from recognized
  primitive calls in function bodies, propagates them transitively
  across resolved calls and protocol `@max_shape` bounds, and
  judges them against an authored `@arch_module(requires: [...])`
  pin.
- `exposes` independently declares the surface offered to peer
  cogs during composition (`B.requires ⊆ A.exposes`); it does not
  widen what the body is allowed to exercise.
- Over-declaration is surfaced separately as `dead_rights` when
  the inferred surface is closed; under-declaration against an
  explicit `requires` pin is the `AP-001` escalation error.

## 5. The compile-time / runtime split

The compile-time work happens in sequential phases:

```text
   ┌─────────────────────────────────────┐
   │  Phase 1: value type-check          │
   │  (Hindley-Milner + refinements)     │
   │                                     │
   │  → checks computational properties  │
   │  → checks context signatures (E6xx) │
   └────────────┬────────────────────────┘
                │
                ▼
   ┌─────────────────────────────────────┐
   │  Phase 2: ATS-V architectural check │
   │  (phase_ats_v: Shape + row infer)   │
   │                                     │
   │  → checks capability discipline     │
   │  → checks boundary & lifecycle pins │
   │  → checks proof-honesty inputs      │
   └────────────┬────────────────────────┘
                │
                ▼
   ┌─────────────────────────────────────┐
   │  Phase 3: anti-pattern catalog      │
   │  (46 RFC-coded checks)              │
   │                                     │
   │  → AP-001 .. AP-046                 │
   └─────────────────────────────────────┘
```

Value type checking and ATS-V architectural checking are
independent layers; the 46-pattern catalog consumes the parsed
`Shape`, inferred capability surface, cross-cog registry, and
proof-honesty inputs.

At runtime, *only* the context-system DI persists. Capabilities
and computational properties are erased; they are compile-time-only.

## 6. Concrete diagnostic surfaces

Each axis has its own diagnostic family with stable error codes:

### 6.1 Capability diagnostics — `ATS-V-AP-NNN`

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                          does not declare Network in `requires`.
   |
note: cog `payment.settlement` declares
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Suggested fix: Add to @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
```

### 6.2 Computational property diagnostics — `E503` / `E504`

```text
error<E503>: a pure function has side effects
  --> src/lib.vr:11:12
   |
11 |     pure_calc(fetch_score(user))
   |               ^^^^^^^^^^^^^^^^^ calls a function with computational
   |                                 properties {Async, IO}, excluded by `pure fn`.
```

### 6.3 Context diagnostics — `E600` / `E613`

```text
error<E600>: context not provided
  --> src/main.vr:7:5
   |
7  |     fetch_score(user_id)
   |     ^^^^^^^^^^^^^^^^^^^^ requires `FraudClient` provider in scope.
   |
help: add `provide FraudClient = …;` in an enclosing scope, or
      declare `using [FraudClient]` on the enclosing function.
```

See the [Glossary](/docs/reference/glossary) and
[Anti-pattern overview](./anti-patterns/overview.md) for the
canonical terminology and `ATS-V-AP-NNN` registry.

## 7. Worked example — the same code, three perspectives

A single function viewed from each axis:

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
               Capability.Read(ResourceTag.Database("users")),
               Capability.Read(ResourceTag.Logger),
               Capability.Read(ResourceTag.Config("fraud"))],
    exposes:  [Capability.Read(ResourceTag.Database("users"))],
)
module payment.score;

public async fn score_user(uid: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Config]
{
    let threshold = Config.get("fraud_threshold");
    Logger.info(f"scoring user {uid} against {threshold}");
    let raw = users_db.lookup(uid)?;
    FraudClient.score(raw).await
}
```

The same function from each angle:

| Angle | What it tells us |
|-------|------------------|
| **Architect** (capability axis) | This cog's `requires` pin permits outbound gRPC, reading the `users` database, logging, and reading `fraud` config; its `exposes` surface offers database read to peers. |
| **Caller** (property axis) | This function carries `{Async, Fallible, IO}` — it suspends, may return `Err`, and performs I/O. |
| **Operator** (context axis) | At runtime, the call site must `provide` a `FraudClient`, a `Logger`, and a `Config` provider. |

Three audiences, three independent specifications, all carried by
the same code. None of the three is derivable from the others
without information loss.

## 8. The orthogonality applied — choosing the right axis

A guideline for code reviewers:

- *"This cog should never write to disk."* → **Capability**
  constraint. Express via `@arch_module(requires: [...])` and rely
  on `AP-001` (and `verum arch query`) to enforce.
- *"This function must not perform I/O or mutate caller state."* →
  **Property** constraint. Mark the function `pure fn` so the
  compiler rejects `IO`, `Async`, `Mutates`, `ReadsExternal`,
  `WritesExternal`, `FFI`, and `Spawns`.
- *"This call needs a logger right now."* → **Context**
  constraint. Express via `using [Logger]` on the function.

Choose the axis that matches the level of granularity. A
capability constraint applies to *all* code in the cog; a property
constraint applies to *one* function; a context constraint applies
to *one call*.

## 9. Common confusions resolved

### "Isn't `using [Logger]` already a capability?"

No. `using [Logger]` is a *runtime DI binding* — a `Logger`
provider must be supplied via `provide` at the call site. The
corresponding architectural capability is
`Capability.Read(ResourceTag.Logger)` (or the `@arch_module(...)`
spelling `Capability.Custom("logger")`, represented as
`Capability.CustomCapability("logger")` in
`core.architecture.types.Capability`), which is a compile-time
architectural permission in `@arch_module(...)`. The two live at
different layers and answer different questions.

### "Aren't algebraic effects exactly this?"

Verum does *not* have algebraic effects. The computational-property
system tracks `PropertySet` (`Pure`, `IO`, `Async`, `Fallible`,
`Mutates`, `Divergent`, `Allocates`, `Deallocates`, `ReadsExternal`,
`WritesExternal`, `FFI`, `Spawns`, plus resource-tagged `Reads` /
`Writes` / `SpawnsKind`) at compile time with zero handler
machinery. The context system is dependency injection with static
requirement checking, not algebraic-effect handlers. Calling
computational properties "algebraic effects" misstates both
mechanisms.

### "Why not put capabilities on functions instead of cogs?"

Per-function capability rows exist as the *inferred* view
(`verum arch query` emits per-function `functions[].atoms` and
`open_over` row variables, and protocol seams bound implementations
via `@max_shape(...)`). The primary *declared* capability pin lives
at the cog level because architectural review is cog-grained —
auditors inspect modules and composition seams rather than
maintaining duplicate annotations on every private helper.

## 10. Cross-references

- [Capability primitive](./primitives/capability.md) — the
  architectural permission type.
- [Functions — purity and computational properties](../language/functions.md#purity-and-computational-properties) —
  function-level `pure fn` and `PropertySet` checking.
- [Context system](../language/context-system.md) — the runtime DI
  mechanism (`context`, `provide`, `using`).
- [ATS-V-2 inference-first architecture](./ats-v2-direction.md) —
  row-based capability inference and `verum arch query`.
- [Anti-pattern AP-001 CapabilityEscalation](./anti-patterns/classical.md#ap-001).
- [Anti-pattern AP-022 CapabilityLaundering](./anti-patterns/articulation.md#ap-022)
  — multi-hop capability escalation across composition chains.
- [Verification → soundness gates](../verification/soundness-gates.md)
  — audit-level verification gates across releases.
