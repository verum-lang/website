---
sidebar_position: 2
title: "Capability — first-class possibility"
description: "The Capability primitive: every architectural permission is a value, conserved across composition, and orthogonal to the context system."
slug: /docs/architecture-types/primitives/capability
---

# Capability — first-class possibility

A **capability** is a first-class architectural permission: a value
of type `Capability`, declared explicitly, conserved across cog
composition, and checked at compile time. Capabilities answer the
question *"what may this cog do?"* — not *"which providers must be
wired at runtime"* (that is the [context
system](../../language/context-system.md)) and not *"what
computational properties does the body carry"* (that is
[computational properties](../../language/functions.md#purity-and-computational-properties)).

The orthogonality of these three axes is documented in
[Three orthogonal axes](../orthogonality.md). This page focuses on
the Capability primitive itself.

## 1. The capability type

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);
```

Nine variants cover the full architectural permission surface.
Each variant carries enough payload that auditors can tell two
capabilities of the same kind apart — `Read(File("./config"))` is
distinct from `Read(File("./users"))`.

The supporting variant types describe the *targets* of each
capability:

```verum
public type ResourceTag is
    | Database(Text)
    | File(Text)
    | Memory(Text)
    | Config(Text)
    | Logger
    | Random
    | CustomResource(Text);

public type ExecTarget is
    | Ffi(Text, Text)        // (library_name, symbol)
    | Syscall(Int)
    | Program(Text)
    | CustomTarget(Text);

public type PrivilegeRealm is
    | Admin
    | Root
    | Audit
    | CustomRealm(Text);

public type TaskLifetime is
    | ScopedToParent
    | Detached
    | Deadlined(Int);        // deadline duration in milliseconds

public type ExpirationPolicy is
    | AtUnixTime(Int)        // Unix-epoch seconds
    | AfterDuration(Int)     // duration in milliseconds
    | OnEvent(Text);

public type PersistenceMedium is
    | Disk(Text)
    | DatabaseMedium(Text)
    | DistributedLog(Text);

public type NetProtocol is
    | Tcp
    | Udp
    | Unix
    | Tls
    | Quic
    | Http
    | Http2
    | Http3
    | Grpc
    | WebSocket
    | Mqtt
    | Amqp;

public type NetDirection is
    | Inbound | Outbound | Bidirectional;
```

The 12 `NetProtocol` variants cover the canonical wire-protocol set
ATS-V tracks at the architectural layer. The HTTP family
distinguishes `Http` (HTTP/1.x) from `Http2` and `Http3` because
the audit checks against deployed config differ — `Http2` carries
the Rapid-Reset CVE-2023-44487 surface, `Http3` introduces
QUIC-transport considerations, and `Http` (1.x) has its own
operational profile. The `WebSocket`, `Mqtt`, and `Amqp` variants
cover bidirectional message-queue style protocols where direction
semantics is typically `Bidirectional`.

## 2. The two slots — `exposes` vs `requires`

A cog's `Shape` carries two independently authored constraints:

- **`requires`** limits the capabilities the component requires. The compiler
  compares inferred body usage with this constraint. A recognized use outside
  an explicit requirement is an `AP-001 CapabilityEscalation`.
- **`exposes`** describes capabilities offered to other components for
  composition. It does not grant the body additional permissions, and body-use
  inference alone does not verify this offered surface.

An omitted field imposes no constraint on that surface. An explicit empty list
constrains it to be empty. Metadata such as `foundation` or `lifecycle` does not
imply `requires: []`. Capability declarations do not install runtime context
providers; that is the role of `provide` and `using` in the
[context system](../../language/context-system.md).

## 3. Capability conservation across composition

The structural composition check compares a consumer's requirements with a
provider's exposed capabilities. This checks the supplied architectural values;
it does not by itself prove that the implementation delivers those capabilities,
that a runtime provider is installed, or that replacing a component preserves
behavior and resource ownership.

Compiler capability inference separately propagates facts through resolved calls.
Making a helper private does not remove its required capabilities. Unresolved
calls and open rows remain visible in the query, and their absence cannot be
inferred from an incomplete graph. A sound implementation-correspondence claim
also needs evidence for the selected code, configuration and boundary contract.

## 4. Ergonomic constructors

In Verum code that constructs `Capability`, `Boundary`, or
`ModuleShape` values programmatically (for example, Verum-side
audit helpers, test fixtures, or shape builders), writing
`Capability.Network(NetProtocol.Http2, NetDirection.Inbound)`
repeatedly is verbose. The standard library ships thirteen
**ergonomic capability builders** and two **`ExpirationPolicy`
builders** in
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)
that return the canonical `Capability` variants directly.

:::note{title="Attribute syntax vs library builders"}
In `@arch_module(requires: [...], exposes: [...])` attributes,
the kernel parser (`verum_kernel::arch_parse::parse_capability`)
parses **canonical `Capability.<Variant>(...)` constructor forms**
directly from the AST. Use the canonical constructors inside
`@arch_module(...)` annotations, and use the `capability_*`
functions in Verum code that constructs `Capability` values at the
library level.
:::

### 4.1 Network capability builders

| Builder | Equivalent canonical form | Use |
|---|---|---|
| `capability_http_inbound()`       | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)`        | HTTP/1.1 inbound (legacy clients) |
| `capability_http2_inbound()`      | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)`       | HTTP/2 inbound (browser + modern CLI) |
| `capability_http3_inbound()`      | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)`       | HTTP/3 inbound (QUIC) |
| `capability_http_outbound()`      | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)`       | Outbound HTTP (any version, abstract) |
| `capability_grpc_inbound()`       | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)`        | gRPC server |
| `capability_websocket_inbound()`  | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)`   | WebSocket server |

### 4.2 Persistence capability builders

| Builder | Equivalent canonical form | Use |
|---|---|---|
| `capability_persist_database(connection_tag: Text)` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` | SQL connection (e.g. `"postgres"`, `"mysql/main"`) |
| `capability_persist_disk(path: Text)`               | `Capability.Persist(PersistenceMedium.Disk(path))`                     | Filesystem / object-store URI (e.g. `"s3://bucket/prefix/"`) |
| `capability_persist_log(topic: Text)`               | `Capability.Persist(PersistenceMedium.DistributedLog(topic))`          | Kafka / NATS / Redis-Streams topic |

### 4.3 Spawn capability builders

| Builder | Equivalent canonical form | Use |
|---|---|---|
| `capability_spawn_structured()`                                  | `Capability.Spawn(TaskLifetime.ScopedToParent)`                  | Structured-concurrency spawn (the canonical default) |
| `capability_spawn_detached()`                                    | `Capability.Spawn(TaskLifetime.Detached)`                        | Long-running daemon with operator-controlled shutdown |
| `capability_spawn_deadlined(d: &Duration)`                       | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))`         | Explicit-deadline worker |

### 4.4 Time-bound capability builders

| Builder | Equivalent canonical form | Use |
|---|---|---|
| `capability_time_bounded(d: &Duration)` | `Capability.TimeBound(expiration_after_duration(d))` | Capability that expires after a typed duration (sessions, signed URL leases) |
| `expiration_after_duration(d: &Duration)` | `ExpirationPolicy.AfterDuration(d.as_millis())` | The underlying `ExpirationPolicy` form for use with `Capability.TimeBound(...)` directly |
| `expiration_at_seconds(unix_seconds: Int)` | `ExpirationPolicy.AtUnixTime(unix_seconds)` | The underlying `ExpirationPolicy` form for absolute deadlines |

### 4.5 Attribute declaration vs library construction

A module declaration using **canonical** variant constructors in
`@arch_module(...)` (parsed directly by `arch_parse`):

```verum
@arch_module(
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http,  NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
)
module verum_registry.root;
```

Constructing the exact same capability list in **Verum library code**
using the ergonomic builders from `core.architecture.types`:

```verum
mount core.architecture.types.{
    Capability,
    capability_http2_inbound,
    capability_http_outbound,
    capability_persist_database,
    capability_persist_disk,
    capability_spawn_structured,
    capability_time_bounded,
};
mount core.time.duration.Duration;

public fn registry_capabilities() -> List<Capability> {
    [
        capability_http2_inbound(),
        capability_http_outbound(),
        capability_persist_database("postgres"),
        capability_persist_disk("s3://verum-registry-prod/"),
        capability_spawn_structured(),
        capability_time_bounded(&Duration.from_hours(1)),
    ]
}
```

Both produce the exact same canonical `Capability` variant values.
The cross-side pin suite ([cross-side-pin](../cross-side-pin.md),
via `pin_capability_variants_aligned`) pins the nine `Capability`
variants, `capability_tag`, and `CapabilitySchema` between
`core/architecture/types.vr` and `verum_kernel`; the thirteen
`capability_*` and two `expiration_*` helper builders are pure-Verum
convenience constructors built directly on those variants.

### 4.6 When to use canonical variants directly

Three situations require or prefer the canonical constructors:

1. **`@arch_module(...)` attributes**: the kernel attribute parser
   matches canonical `Capability.<Variant>(...)` constructor forms
   directly.
2. **Pattern matching**: an audit consumer walking `exposes` or
   `requires` matches against `Capability.Read(...)`,
   `Capability.Network(...)`, etc.
3. **Uncommon shapes**: `Capability.Network(NetProtocol.Mqtt,
   NetDirection.Bidirectional)` has no builder — canonical
   constructors cover the full `NetProtocol × NetDirection` space.

## 5. Row-based capability inference

The compiler infers required capabilities from function bodies via
row-based transitive analysis (`verum_kernel::arch_capability_inference`
and `phase_ats_v`):

- Direct calls to paths registered in `canonical_ontology()` (for
  example `core.io.fs.read_file`, `core.net.tcp.connect`,
  `core.shell.exec`, `core.security.random.bytes`, `core.io.fs.fsync`)
  produce `computed` capability atoms.
- Call edges propagate summaries transitively across local helpers
  (including mutually recursive SCCs) and previously compiled
  modules in the session.
- Calls through protocol parameters contribute the protocol's
  `@max_shape(...)` bound as a `cited` fact; unresolved callees
  and open callback rows are surfaced explicitly rather than
  guessed.

When a module authors `@arch_module(requires: [...])`, any
inferred capability outside that pin triggers
`ATS-V-AP-001 CapabilityEscalation`. Inspect the inferred surface,
authored pins, escalations, dead rights, and unresolved calls
directly via:

```bash
verum arch query --at src/avatar_store.vr --json
```

See [ATS-V-2 inference-first architecture](../ats-v2-direction.md#what-ships-today)
for the complete query contract.

## 6. The `consumes` field

Adjacent to `exposes` and `requires` on `ModuleShape` is
`consumes: List<Text>`, which declares bounded resources expended
by the cog (such as entropy or compute budgets):

```verum
@arch_module(
    consumes: ["randomness/16384 bytes", "compute/1000000 ops"],
)
module my_app.keygen;
```

Where `requires` lists capabilities permitted for the cog's body,
`consumes` tracks explicit expenditure entries. To prevent
free-form string injection into downstream accounting (`AT-5`
closure `kernel_arch_consumes_format_check`), every entry MUST
match the canonical grammar:

```text
<resource_kind>/<positive_int> <unit>
```

where `<unit>` is one of `{bytes, ops, ms, ns}`. Malformed entries
trigger [`AP-025 DeclarationDrift`](../anti-patterns/articulation.md#ap-025)
at `Error` severity.

| Example entry | Meaning |
|---------------|---------|
| `"randomness/16384 bytes"` | 16 384 bytes of cryptographic randomness |
| `"compute/1000000 ops"` | 1 000 000 bounded compute operations |
| `"deadline/50 ms"` | 50 milliseconds of deadline budget |
| `"timer/500 ns"` | 500 nanoseconds of timer budget |

## 7. Capability — property — context: the orthogonality

A common misreading: "capability is the same as side effect, just
written down architecturally". It is not. The three concepts are
*orthogonal* and play different roles.

| Axis | Where it lives | When it's checked | Cost |
|------|----------------|-------------------|------|
| **Capability** | `@arch_module(requires: [...], exposes: [...])` | compile-time architectural | 0 ns |
| **Property** | `fn f(...) -> T {...}` carries `PropertySet` (`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …) | compile-time function-type | 0 ns |
| **Context** | `using [Database, Logger]` clause on `fn` | compile-time DI signature, runtime lookup | ~5–30 ns lookup |

A function may simultaneously:

- Belong to a cog whose `requires` permits
  `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)`.
- Carry computational properties `{Async, Fallible, IO}` (its body
  actually performs async I/O that may fail).
- Require context `using [Logger, MetricsSink]` (the runtime
  must provide these providers).

Each of the three axes covers a different aspect:

- A function whose body exercises network I/O outside its cog's
  authored `requires` pin is an `ATS-V-AP-001 CapabilityEscalation`.
- A `pure fn` whose body performs I/O is a computational-property
  error (`E503`, caught by type checking, not ATS-V).
- A function `using [Logger]` whose call site does not `provide`
  a `Logger` is a context-resolution error (`E600`, caught by the
  context system, not ATS-V).

For the full discussion see [Three orthogonal axes](../orthogonality.md).

## 8. Substructural quantity

A capability's multiplicity — whether a binding is erased, used
exactly once, or used freely — is *not* expressed inside the
`Capability` variant. Verum carries a Quantitative Type Theory
(QTT) discipline on bindings via `@quantity(0 | 1 | omega)`:

| Quantity | Meaning |
|----------|---------|
| `0` | erased — compile-time / proof-only binding, zero runtime uses |
| `1` | linear — binding must be used exactly once |
| `omega` | unrestricted — binding may be used freely (the default) |

A capability *binding* inherits the quantity discipline of its
binding site. A linear capability — one that may be exercised
exactly once — is bound under `@quantity(1)` (violations correspond
to `AP-002 CapabilityLeak` and `AP-016 CapabilityDuplication` in
`verum_kernel::arch_anti_pattern`, which are exercised via kernel
tests/probes and not yet wired into `PhaseInputs` or
`verum audit --arch-corpus`). The `Capability` *type* itself stays
small (nine variants) and delegates multiplicity to the existing
substructural surface.

## 9. Capability and the context system — bridging the two

The context system (`using [Database, Logger]`) is Verum's runtime
DI mechanism; the capability primitive is Verum's compile-time
architectural mechanism. They cooperate asymmetrically:

```text
context    →  capability  : using [Database, Logger] motivates pinning those resources in requires
capability ↛  context     : declaring a capability does NOT install or imply a runtime provider
```

A cog whose functions rely on `Database` and `Logger` records
matching architectural pins in `@arch_module(requires: [...])` —
such as `Capability.Read(ResourceTag.Database("main"))` and
`Capability.Read(ResourceTag.Logger)` — while call sites supply
runtime implementations with `provide`. Capability declarations
never synthesize runtime providers, and runtime `provide` blocks
never widen a cog's authored `@arch_module(requires: [...])` pin.

## 10. Custom capabilities

Codebases that need capability tags beyond the eight built-in
variants use `Capability.CustomCapability(Text)` on the Verum side
(and `Capability.Custom("tag")` inside `@arch_module(...)`).

To close attack vector `AT-1` (`kernel_arch_capability_ontology_check`
in `core.architecture.anti_patterns`), custom capability tags are
**not** arbitrary unvalidated strings: every custom tag used in an
`@arch_module(...)` declaration must be registered in the canonical
capability ontology (`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`)
or a corpus-extended registry. The seven baseline registered custom
tags are:

- `"logger"`, `"metrics"`, `"tracing"` (observability)
- `"config_read"`, `"config_admin"` (configuration; `config_admin`
  sets `transfers_privilege: true`)
- `"supervisor_spawn"` (structured concurrency supervision)
- `"kernel_intrinsic"` (kernel-discharge invocation;
  `transfers_privilege: true`)

Unregistered custom tags are rejected at the ATS-V phase rather
than silently passing as unchecked privileges.

## 11. Worked example — capability flow

Consider a three-cog stack:

```text
   app.web_handler  ─────► app.avatar_store  ─────►  storage.s3_client
   (HTTP boundary)         (Avatar logic)            (S3 wire calls)
```

The architectural shapes:

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    exposes:  [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
)
module storage.s3_client;

@arch_module(
    requires:      [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    composes_with: ["storage.s3_client"],
    // NOTE: does NOT expose Network — encapsulates the s3_client
)
module app.avatar_store;

@arch_module(
    requires:      [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Network(NetProtocol.Http, NetDirection.Inbound)],
    composes_with: ["app.avatar_store"],
)
module app.web_handler;
```

What the architectural checks confirm:

1. `storage.s3_client` pins outbound TCP in `requires` and offers
   it in `exposes`.
2. `app.avatar_store` composes with `storage.s3_client` (whose
   `exposes` satisfies the outbound TCP requirement) and exposes
   only database read/write to upstream callers without re-exposing
   `Network`.
3. `app.web_handler` composes with `app.avatar_store` (whose
   `exposes` satisfies `web_handler`'s database requirements) and
   exposes inbound HTTP.

An auditor reads the three Shapes and sees the intended capability
encapsulation across the stack; `verum arch query` verifies each
cog's body against its authored `requires` pin.

## 12. Capability and security boundaries

ATS-V capabilities are an *architectural* discipline, not a
sandbox. They tell auditors *what the program may do*; they do
not, on their own, prevent a malicious cog from reaching the
syscall layer. For runtime sandboxing see
[security/regions](../../stdlib/security/regions.md) and
[security/labels](../../stdlib/security/labels.md), which
implement runtime label-flow control under the same capability
vocabulary.

Architectural capabilities and runtime regions cooperate: a cog
that declares `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)`
and runs inside a region that strips network access at runtime is
well-typed architecturally but *will* trip the runtime check. The
two layers are independent quality gates.

## 13. Cross-references

- [Three orthogonal axes](../orthogonality.md) — Capability /
  Property / Context.
- [Boundary](./boundary.md) — what crosses the cog edge.
- [Shape](./shape.md) — the aggregate carrier.
- [ATS-V-2 inference-first architecture](../ats-v2-direction.md) —
  row-based capability inference and `verum arch query`.
- [Anti-pattern AP-001 CapabilityEscalation](../anti-patterns/classical.md#ap-001)
- [Anti-pattern AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)
- [Context system](../../language/context-system.md) — the runtime
  DI mechanism that exposes dependencies as providers.
- [Functions — purity and computational properties](../../language/functions.md#purity-and-computational-properties) —
  the function-level computational-property system.
- [Security capabilities](../../stdlib/security/capabilities.md) —
  the runtime label-flow enforcement.
