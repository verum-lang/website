---
sidebar_position: 14
title: capabilities — permission gating and boundaries
description: Runtime permission gating via core.security.permission, value-level capability restrictions, compiler classification annotation limits, and separation from runtime labels.
status: partial
status_detail: "Ring 5 (domain). core-tests/security/permission passes under the interpreter; value-level capability restrictions and compiler classification annotations operate as distinct mechanisms, and native AOT parity is tracked separately."
---

# Capabilities, permission gating, and classification boundaries

**Ring 5 (`domain`) — `core.security.permission` runtime gating and language-level capability boundaries**

Verum separates four mechanisms that are often conflated in security
reviews. Knowing which mechanism enforces what prevents false reliance
on unsupported annotations:

| Mechanism | Module / Syntax | What it actually does |
|---|---|---|
| **Runtime permission router** | `core.security.permission` | Routes explicit runtime permission checks `(PermissionScope, target_id)` through the host/interpreter `PermissionRouter` with cached decisions and telemetry counters |
| **Value-level capability restrictions** | `T with [Read, Write]` | Attenuates operations permitted on a value at the type level (never grants new authority) |
| **Runtime classification tags** | `core.security.labels` | Carries runtime `Label` values and explicit `flows_to` / `join` comparisons |
| **Compiler classification annotations** | `@classification`, `@declassify` | Static declaration and context-boundary checks under elevated `mls_level`; separate from runtime labels |

:::warning{title="No core.security.capabilities module or @cap(...) contract"}
`core.security.capabilities` is **not** a standard-library module, and
`@cap(...)` is **not** a built-in authorization attribute. An
unrecognized attribute may compile with a warning without enforcing any
policy. Consult the [attribute registry](/docs/reference/attribute-registry)
for recognized attributes, and use `core.security.permission` for
runtime permission checks.
:::

---

## `core.security.permission` — runtime permission router

`core.security.permission` exposes the standard-library bridge to the
runtime `PermissionRouter`. Gated system operations — raw syscalls,
filesystem accesses, network binds/connects, process control, raw
memory operations, cryptographic host-RNG/HSM calls, and privileged
clocks — route `(scope, target_id)` pairs through this router before
executing. A `Deny` decision short-circuits the operation into a
structured `PermissionDenied` error.

### Quick start — gating filesystem and network operations {#quick-start}

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, permission_stats,
};

fn main() {
    let target = stable_path_id(&"/etc/verum.toml");
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => {}
        Result.Err(_) => {}
    }
    let _stats = permission_stats();
}
```

Wrapping a concrete operation behind a helper returning `Result`:

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, stable_address_id,
};

fn guard_config_read(path: &Text) -> Result<(), Text> {
    let target = stable_path_id(path);
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => Result.Ok(()),
        Result.Err(denied) => Result.Err(denied.message()),
    }
}

fn guard_outbound_tcp(host: &Text, port: UInt16) -> Result<(), PermissionDenied> {
    let target = stable_address_id(host, port);
    check_permission(PermissionScope.Network, target)
}
```

### `PermissionScope`

Scopes partition target identifier namespaces so a decision in one
namespace cannot alias or poison another (for example,
`(PermissionScope.Syscall, 99)` and `(PermissionScope.FileSystem, 99)`
occupy distinct cache keys).

```verum
mount core.security.permission.{PermissionScope};

public type PermissionScope is
    | Syscall
    | FileSystem
    | Network
    | Process
    | Memory
    | Cryptography
    | Time;
```

| Variant | Wire tag | Typical `target_id` convention |
|---|---|---|
| `PermissionScope.Syscall` | `0_u32` | Platform syscall number |
| `PermissionScope.FileSystem` | `1_u32` | Stable hash of resolved path (`stable_path_id`) |
| `PermissionScope.Network` | `2_u32` | Stable hash of `"host:port"` (`stable_address_id`) |
| `PermissionScope.Process` | `3_u32` | Process / signal operation kind |
| `PermissionScope.Memory` | `4_u32` | Raw memory region kind or size class |
| `PermissionScope.Cryptography` | `5_u32` | Cryptographic algorithm or host-RNG / HSM tag |
| `PermissionScope.Time` | `6_u32` | Privileged clock identifier (e.g. `clock_settime`) |

Methods on `PermissionScope`:

- `name(self) -> Text` — returns the stable variant name (`"Syscall"`, `"FileSystem"`, …).
- `to_wire_tag(self) -> UInt32` — maps the scope to its `0..=6` wire tag.
- `from_wire_tag(tag: UInt32) -> Maybe<PermissionScope>` — inverse mapping; returns `Maybe.None` for unrecognized tags.

### `PermissionDecision` and `PermissionDenied`

```verum
mount core.security.permission.{PermissionDecision, PermissionDenied, PermissionScope};

public type PermissionDecision is
    | Allow
    | Deny;

public type PermissionDenied is {
    scope: PermissionScope,
    target_id: UInt64,
    policy: Maybe<Text>,
};
```

`PermissionDenied` keeps its `scope`, `target_id`, and `policy` fields private; callers format denials via `.message(self) -> Text`.

| Type | Method | Signature | Behavior |
|---|---|---|---|
| `PermissionDecision` | `is_allow` | `fn(self) -> Bool` | `true` for `Allow`, `false` for `Deny` |
| `PermissionDecision` | `is_deny` | `fn(self) -> Bool` | `true` for `Deny`, `false` for `Allow` |
| `PermissionDenied` | `new` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDenied` | Constructs a denial with `policy: Maybe.None` |
| `PermissionDenied` | `with_policy` | `fn(scope: PermissionScope, target_id: UInt64, policy: Text) -> PermissionDenied` | Constructs a denial attributing a named policy rule |
| `PermissionDenied` | `message` | `fn(self) -> Text` | Formats `"permission denied: <Scope>(<target_id>)"` plus rule attribution when present |

### Routing checks and target-ID helpers

| Function | Signature | Purpose |
|---|---|---|
| `check_permission` | `fn(scope: PermissionScope, target_id: UInt64) -> Result<(), PermissionDenied>` | Idiomatic `?`-compatible permission gate |
| `permission_decision` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDecision` | Typed `Allow` / `Deny` result without constructing `PermissionDenied` |
| `is_permitted` | `fn(scope: PermissionScope, target_id: UInt64) -> Bool` | Boolean fast check when no error context is needed |
| `permission_check_wire` | `fn(scope_tag: UInt32, target_id: UInt64) -> UInt32` | Low-level `@intrinsic("permission_check_wire")` returning `0_u32` (Allow) or `1_u32` (Deny) |
| `stable_path_id` | `fn(path: &Text) -> UInt64` | Deterministic non-cryptographic FNV-1a 64-bit hash of a path string |
| `stable_address_id` | `fn(host: &Text, port: UInt16) -> UInt64` | Allocation-free FNV-1a 64-bit hash of `"host:port"` |

### Router observability — `PermissionStats`

`PermissionStats` reads five runtime counters from the router without
allocating, letting tests and production audits verify cache behavior
and confirm whether a host policy was exercised.

```verum
mount core.security.permission.{
    PermissionStats, PermissionScope,
    permission_stats, permission_clear_stats,
    permission_decision, is_permitted, stable_path_id,
};

public type PermissionStats is {
    total: UInt64,
    last_entry_hits: UInt64,
    map_hits: UInt64,
    policy_invocations: UInt64,
    denials: UInt64,
};

fn audit_permission_checks(path: &Text) -> Bool {
    permission_clear_stats();
    let target = stable_path_id(path);
    let _decision = permission_decision(PermissionScope.FileSystem, target);
    let _allowed = is_permitted(PermissionScope.FileSystem, target);

    let stats: PermissionStats = permission_stats();
    let _hits: UInt64 = stats.cache_hits();
    let _rate_bps: UInt64 = stats.cache_hit_rate_bps(); // 0..=10000 basis points
    stats.observed_active_policy()
}
```

`PermissionStats` keeps its five counter fields private; external callers inspect them through `cache_hits()`, `cache_hit_rate_bps()`, `observed_active_policy()`, or raw `permission_stats_read_wire(0..=4)`:

| Item | Signature | Notes |
|---|---|---|
| `permission_stats` | `fn() -> PermissionStats` | Snapshots the five router counters (`total`, `last_entry_hits`, `map_hits`, `policy_invocations`, `denials`) into an opaque `PermissionStats` |
| `permission_clear_stats` | `fn()` | Resets all five counters to zero while preserving the `(scope, target_id)` decision cache |
| `PermissionStats.cache_hits` | `fn(self) -> UInt64` | Returns `last_entry_hits + map_hits` |
| `PermissionStats.cache_hit_rate_bps` | `fn(self) -> UInt64` | Cache hit rate in basis points (`0..=10000`; returns `0` when `total == 0`) |
| `PermissionStats.observed_active_policy` | `fn(self) -> Bool` | `true` when `policy_invocations > 0` or `denials > 0` |
| `permission_stats_read_wire` / `permission_stats_clear_wire` | `fn(selector: UInt32) -> UInt64` / `fn()` | Low-level `@intrinsic` counter selector (`0..=4`; out-of-range returns `0`) and reset |

### Semantics and pitfalls

- **Default router is allow-all.** Unless the embedder or host runtime
  installs an explicit policy, `check_permission` returns
  `Result.Ok(())`. Do not assume `check_permission` denies operations
  without configuring a host policy.
- **Warm-path caching.** Repeated checks for the same `(scope, target_id)`
  hit the one-entry fast cache or backing map. Calling
  `permission_clear_stats()` resets counters only; cached decisions
  remain active.
- **Non-cryptographic target hashes.** `stable_path_id` and
  `stable_address_id` use 64-bit FNV-1a for fast deterministic cache
  keys. Normalize paths (resolving `.`, `..`, and symlinks) before
  hashing so equivalent paths map to the same `target_id`.

---

## Capability restrictions on values

The language provides a separate capability-restricted type form,
`T with [Read, Write]`, which describes restrictions on an existing
value rather than granting authority to a function. See
[capability attenuation](/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired)
and [capability-restricted types](/docs/language/types#capability-restricted-types).

Value-level capability restrictions do not authenticate users or derive
permissions from runtime security labels. Application code must
validate credentials and enforce authorization policies explicitly
before executing privileged operations.

## Runtime labels and declassification

[`core.security.labels`](/docs/stdlib/security/labels) provides runtime
classification tags. A `Labeled<T>` holds a runtime `Label` field rather
than a type-level label parameter, and exports no `declassify`
extractor or automatic audit hook. Its `combine` callback receives raw
values and is not constrained from logging or exporting them; review
callback side effects directly.

## Compiler classification annotations {#compiler-classification-annotations}

Compiler handling for `@classification` and `@declassify` is separate
from both `core.security.permission` and runtime `Labeled<T>` tags. In
the classification down-flow walker, `@declassify` on a function causes
that function's body to be skipped; it does not unwrap a `Labeled<T>`,
require a runtime permission check, or prove that releasing data is
safe.

The ordinary compilation pipeline enforces declaration and
context-boundary checks under an elevated `mls_level`. The
call-classification walker is not integrated into that pipeline, and
its classification sidecar does not provide lexical or
imported-signature tracking. Passing declaration checks therefore does
not establish noninterference or prevent every interprocedural
disclosure.

The annotation reader and walker live in
[`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs)
and
[`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs).
Treat runtime permission routing (`core.security.permission`),
value-level capability types, runtime `Label` comparisons, and compiler
classification annotations as separate mechanisms during security
review.

## See also

- [`core.security.labels`](/docs/stdlib/security/labels) — runtime classification tags, `flows_to`, and `join`
- [`core.security.regions`](/docs/stdlib/security/regions) — Tofte-Talpin region-calculus model
- [Security guide](/docs/guides/security) — application security practices
- [Capability-restricted types](/docs/language/types#capability-restricted-types) — value-level `T with [...]` type syntax
- [Attribute registry](/docs/reference/attribute-registry) — recognized compiler attributes
