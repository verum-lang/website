---
sidebar_position: 13
title: regions — Tofte-Talpin region calculus
description: Algebraic data types and escape-check functions for modelling Tofte-Talpin regions, lifetime environments, and region sets.
status: partial
status_detail: "Ring 5 (domain). core-tests/security/regions passes under the interpreter; runtime generational arenas live in core.mem.arena, and native AOT parity is tracked separately."
---

# `core.security.regions` — region calculus

**Ring 5 (`domain`) — Algebraic Tofte-Talpin region-calculus model**

## What is this module, really?

This module is **not** a runtime region allocator, and it is **not** an
automatic compiler pass. It is a standalone **algebraic toolkit** of
ordinary Verum data types and pure functions that let you *model*
Tofte-Talpin lifetimes, region sets, lifetime environments, and the
escape-soundness check programmatically.

The actual runtime bump-pointer allocator lives in
**[`core.mem.arena`](/docs/stdlib/mem)** (`GenerationalArena`), and
Weft's per-request arena pool lives in
[`core.net.weft.arena_pool`](/docs/stdlib/net/weft/overview)
(`ArenaPool`). `core.security.regions` is the companion algebraic model
— useful for analyses, tests, DSLs, and custom verification tools that
reason about region sets as explicit values.

### Two things that both get called "regions"

| Concept | Where | What it is |
|---|---|---|
| **Runtime generational arena** | `core.mem.arena.GenerationalArena`, `core.net.weft.arena_pool.ArenaPool` | A live bump-pointer allocator with O(1) mass invalidation via generation bump. Used at runtime. |
| **Region-calculus model** | `core.security.regions` (this module) | Tofte-Talpin algebra as ordinary runtime data types: `Lifetime`, `LifetimeSet`, `LifetimeEnv`, `LifetimeType`, `EscapeVerdict`, and `check_no_escape`. |

If you are writing ordinary application code and want an
arena-allocated scope, use the runtime allocators in
[`core.mem.arena`](/docs/stdlib/mem) or
[Weft's `arena_pool`](/docs/stdlib/net/weft/overview).

If you are building a static analyser, DSL, or test harness that models
region-typed values and checks escape conditions explicitly, this
module provides those data structures.

## Quick start {#quick-start}

```verum
mount core.security.regions.{
    Lifetime, EscapeVerdict,
    region, region_set, region_set_union, region_set_is_subset_of,
    region_env, region_env_push, region_type, check_no_escape,
};

fn main() {
    // Caller environment starts with regions ρ and σ, then enters inner region τ.
    let base: List<Lifetime> = [region("ρ"), region("σ")];
    let outer_env = region_env(base);
    let inner_env = region_env_push(outer_env, region("τ"));

    // A composite value depends on both ρ and τ.
    let set_rho = region_set([region("ρ")]);
    let set_tau = region_set([region("τ")]);
    let combined = region_set_union(set_rho, set_tau);
    assert(region_set_is_subset_of(combined, inner_env.in_scope));

    // Safe inside inner_env (τ is still live), but rejected as a return to outer_env.
    let val = region_type("List<Int>", combined);
    assert(check_no_escape(val, inner_env) is EscapeVerdict.Ok);

    let outer_check = region_env([region("ρ"), region("σ")]);
    let escaped = region_type("List<Int>", region_set([region("τ")]));
    match check_no_escape(escaped, outer_check) {
        EscapeVerdict.Ok => panic("expected escape rejection"),
        EscapeVerdict.Escape { region: _, returned_type } => {
            assert_eq(returned_type, "List<Int>");
            print(f"escape blocked for {returned_type}\n");
        }
    }
}
```

## Tofte-Talpin calculus — 30-second refresher

In a region calculus, every allocation is tagged with a *region* name
and references may never outlive the region that owns their target.
Originally introduced by Tofte & Talpin (1997) for ML, the classical
calculus centres on three concepts:

```text
letregion ρ in
    let x = new ρ (Cons 1 (new ρ (Cons 2 (Nil ρ)))) in
    ...use x...
end   // region ρ is deallocated here
```

1. **Lifetimes** — symbolic names for regions (`ρ`, `σ`, …).
2. **Region sets** — the regions a type depends on.
3. **Escape check** — a returned value whose type depends on region `ρ`
   is valid only when the caller's environment includes `ρ`.

`core.security.regions` represents each of these concepts as ordinary
Verum types. Verum itself does **not** expose `letregion` syntax or a
compiler-enforced `@lifetime` region pass; calls to `check_no_escape`
are explicit library calls made by your analysis code.

---

## API

All four record types (`Lifetime`, `LifetimeSet`, `LifetimeEnv`, and
`LifetimeType`) and `EscapeVerdict.Escape` expose their fields `public`,
alongside constructor and set-operation helpers below.

### Lifetimes and region sets

```verum
mount core.security.regions.{
    Lifetime, LifetimeSet, LifetimeEnv, LifetimeType, EscapeVerdict,
    region, region_set, region_set_empty,
    region_set_contains, region_set_union, region_set_is_subset_of,
    region_env, region_env_empty, region_env_push,
    region_type, check_no_escape,
};

/// An abstract region — a named lifetime.
public type Lifetime is { public name: Text };

/// Construct a lifetime from its name.
public fn region(name: Text) -> Lifetime;

/// A set of regions backed by a List<Lifetime>.
/// `region_set_union` and `region_env_push` preserve insertion order and deduplicate by name.
public type LifetimeSet is { public regions: List<Lifetime> };

public fn region_set(regions: List<Lifetime>) -> LifetimeSet;
public fn region_set_empty() -> LifetimeSet;

public fn region_set_contains(s: LifetimeSet, r: Lifetime) -> Bool;
public fn region_set_union(a: LifetimeSet, b: LifetimeSet) -> LifetimeSet;
public fn region_set_is_subset_of(a: LifetimeSet, b: LifetimeSet) -> Bool;
```

### Lifetime environments — "which regions are in scope right now"

```verum
public type LifetimeEnv is { public in_scope: LifetimeSet };

public fn region_env(regions: List<Lifetime>) -> LifetimeEnv;
public fn region_env_empty() -> LifetimeEnv;

/// Push a new region into scope — models entering a region scope.
public fn region_env_push(env: LifetimeEnv, r: Lifetime) -> LifetimeEnv;
```

### Lifetime-typed values

```verum
/// A type paired with the set of regions it depends on.
/// `payload` is a printable representation ("List<Int>", "Tree"),
/// kept as Text so the model stays agnostic to the analysed type system.
public type LifetimeType is {
    public payload: Text,
    public regions: LifetimeSet,
};

public fn region_type(payload: Text, regions: LifetimeSet) -> LifetimeType;
```

### Escape check — the soundness gate

```verum
public type EscapeVerdict is
    | Ok
    | Escape { public region: Lifetime, public returned_type: Text };

/// Returns Ok iff every region the type depends on is in the
/// caller's environment. Escape reports the offending region and
/// the type that would carry it out of scope.
public fn check_no_escape(returned: LifetimeType, env: LifetimeEnv) -> EscapeVerdict;
```

---

Combine `region_env_push` with `region_set_union` (as shown in the [Quick start](#quick-start)) to model entering and leaving nested scopes, or compute the region set of a product type as the union of its component region sets.

---

## When do I use this directly?

Application code rarely calls `core.security.regions` directly.
Legitimate direct uses include:

- **Writing an analysis or verification tool** that models region
  escapes — compute `LifetimeType` values and query `check_no_escape`.
- **Implementing a DSL** that tracks abstract region scopes in user
  space.
- **Educational or formal-methods work** — experimenting with
  Tofte-Talpin escape predicates in Verum.

For everyday arena-backed scoped allocation, use
[`core.mem.arena`](/docs/stdlib/mem) (`GenerationalArena`) or
[`core.net.weft.arena_pool`](/docs/stdlib/net/weft/overview)
(`ArenaPool`).

---

## Relationship to CBGR and memory arenas

Verum's live memory-safety disciplines are CBGR's three reference tiers
plus runtime generational arenas — separate from this algebraic module:

| Mechanism | Per-deref cost | Guarantee |
|---|---|---|
| Default [CBGR](/docs/language/cbgr) (`&T`) | < 15 ns design budget (typically 1–2 ns) | Runtime generation+epoch safety across arbitrary lifetimes |
| Promoted `&checked T` | 0 ns | Compile-time non-escape proven by escape analysis |
| Raw `&unsafe T` | 0 ns | Caller-sworn safety; explicit escape hatch |
| `core.mem.arena.GenerationalArena` | O(1) bulk reset | Generation-checked bump-pointer arena at runtime |
| `core.security.regions` (this module) | Explicit call | Library-level Tofte-Talpin data model; not enforced implicitly by the compiler |

Lifetime tokens such as `'a` parse in function signatures for
readability or migration, but are discarded by the compiler and do not
trigger region checking. Do not rely on lifetime syntax or
`core.security.regions` types to prevent dangling references on their
own — rely on `&T`, `&checked T`, and generational arenas.

---

## Security angle — why regions live in `core.security`

Scoped arenas and escape reasoning address a recurring class of
memory-reuse leaks:

1. **Scope-local clearing.** Resetting a per-request
   `GenerationalArena` advances its generation so stale handles fail
   generation checks rather than reading another request's memory.
2. **Explicit escape modelling.** Tools built on `core.security.regions`
   can check whether a value tagged with request-scoped regions would
   cross into a longer-lived environment before admitting the flow.
3. **Clear separation of concerns.** Runtime arenas perform allocation
   and invalidation; `core.security.regions` provides the abstract
   escape predicate alongside [`core.security.labels`](/docs/stdlib/security/labels).

---

## File layout

| File | Role |
|---|---|
| `core/security/regions.vr` | Tofte-Talpin algebraic model (`Lifetime`, `LifetimeSet`, `LifetimeEnv`, `LifetimeType`, `EscapeVerdict`, `check_no_escape`) |

## Related modules

- [`core.mem.arena`](/docs/stdlib/mem) — the runtime bump-pointer
  allocator (`GenerationalArena`).
- [`core.net.weft.arena_pool`](/docs/stdlib/net/weft/overview) — per-request
  arena pool on top of `GenerationalArena`.
- [`labels`](/docs/stdlib/security/labels) — runtime classification
  tags and explicit flow comparisons, separate from memory regions.
- [`language/cbgr`](/docs/language/cbgr) — the three-tier reference
  safety model.

## References

- Tofte & Talpin, "Region-based memory management" (1997) — the
  original paper.
- Grossman, Morrisett, Jim, Hicks, Wang, Cheney, "Region-based
  memory management in Cyclone" (2002) — Cyclone's region system.
- Tofte, Birkedal, Elsman, Hallenberg, "A retrospective on
  region-based memory management" (2004).
