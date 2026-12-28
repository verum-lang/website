---
sidebar_position: 3
title: "Boundary — typed cross-cog traffic"
description: "The Boundary primitive: every message that crosses a cog edge passes through a typed discipline of message kinds, invariants, wire encoding, and physical layer."
slug: /docs/architecture-types/primitives/boundary
---

# Boundary — typed cross-cog traffic

A **boundary** in ATS-V is the edge of a cog: the point at which
data crosses from inside the cog to outside (or vice versa). The
`Boundary` record describes *what* crosses the edge and *under
which discipline*. Where the [Capability primitive](./capability.md)
answers "what may this cog *do*?", the Boundary primitive answers
"what crosses the cog's *edges*, and how?"

Boundaries are typed and checked through the ontology anti-pattern
band: [`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012)
(declared `preserves` invariant not honoured),
[`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)
(undeclared cross-module message type), and
[`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014)
(network boundary without `AuthenticatedFirst`).

## 1. The Boundary record

```verum
public type Boundary is {
    messages_in:        List<MessageType>,
    messages_out:       List<MessageType>,
    capability_handoff: List<Capability>,
    invariants:         List<BoundaryInvariant>,
    wire_encoding:      WireEncoding,
    physical_layer:     BoundaryPhysicalLayer,
};
```

Six fields in `core.architecture.types.Boundary` (mirroring
`verum_kernel::arch::Boundary`), each carrying a different facet
of the cross-edge discipline.

## 2. `MessageType` — what kinds of message cross

```verum
public type MessageType is
    | TypedMessage(Text, Text)
    | CapabilityTransfer(Text)
    | ControlFrame(Text)
    | RawMessage;
```

Four variants (mirrored on the kernel side as `Typed { name,
schema_hash }`, `CapabilityTransfer { capability_tag }`,
`Control { kind }`, and `Raw`):

- **`TypedMessage(name, schema_hash)`** — a structured value with a
  stable name and schema identifier (e.g., `("UserCreated",
  "user_v3.proto")`). The standard case for application messages.
- **`CapabilityTransfer(capability_tag)`** — a capability handed
  across the boundary. Capabilities crossing a boundary are tracked
  separately from data and surfaced in architectural audits.
- **`ControlFrame(kind)`** — protocol-level frames (`ack`, `ping`,
  handshake, heartbeat) that carry control signals in the protocol.
- **`RawMessage`** — opaque bytes; used for foreign protocols
  whose schema is unknown to the verifier.

A `Boundary` that lists `RawMessage` in its `messages_in` accepts
opaque bytes and forfeits stricter schema checking on those
messages. Sending or receiving an undeclared message type across a
boundary triggers
[`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013).

## 3. `BoundaryInvariant` — what must hold across the edge

```verum
public type BoundaryInvariant is
    | AllOrNothing
    | DeterministicSerialisation
    | AuthenticatedFirst
    | BackpressureHonoured
    | CustomInvariant(Text);
```

Five canonical invariants:

- **`AllOrNothing`** — atomic: either the entire message crosses
  the edge or none of it does. Partial reads of inbound messages or
  partial writes of outbound messages violate the invariant.
- **`DeterministicSerialisation`** — the same value serialises to
  the same bytes every time. Non-canonical encodings (for example,
  unordered `Map` iteration order in a serialised payload) violate
  this invariant.
- **`AuthenticatedFirst`** — authentication completes before any
  payload byte is processed. In the kernel anti-pattern checker
  (`verum_kernel::arch_anti_pattern`), a network boundary that omits
  `AuthenticatedFirst` triggers
  [`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014),
  and a failing invariant entry triggers
  [`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012).
  (Today these three boundary checks — `AP-012`, `AP-013`, `AP-014` —
  are exercised via `arch_probe` and kernel unit tests; `phase_ats_v`
  and `verum audit --arch-corpus` do not yet populate their
  `DiagnosticContext` inputs from function-body walks.)
- **`BackpressureHonoured`** — outbound writes respect flow-control
  signals without unbounded queues; violating it triggers
  `AP-012 InvariantViolation`.
- **`CustomInvariant(name)`** — project-specific named invariant
  resolved at audit time.

## 4. `WireEncoding` — how bytes are laid out

```verum
public type WireEncoding is
    | VerumNative
    | ProtoBuf(Text)
    | JsonEncoding(Text)
    | MsgPack
    | RawBytes;
```

Five encodings (mirrored on the kernel side as `VerumNative`,
`ProtoBuf { schema_path }`, `Json { schema_url }`, `MsgPack`, and
`RawBytes`):

- **`VerumNative`** — Verum's canonical binary encoding; the
  default for intra-Verum traffic.
- **`ProtoBuf(schema_path)`** — Protocol Buffers referencing a
  `.proto` schema path.
- **`JsonEncoding(schema_url)`** — JSON referencing a JSON Schema
  URL or specification.
- **`MsgPack`** — MessagePack encoding.
- **`RawBytes`** — opaque bytes; flagged unless explicitly
  justified.

The wire encoding interacts with `BoundaryInvariant`:
`VerumNative` supports deterministic serialisation directly,
whereas `JsonEncoding` requires an explicit canonicalisation step
(such as sorted keys) to honour `DeterministicSerialisation`.

## 5. `BoundaryPhysicalLayer` — where the boundary lives

```verum
public type BoundaryPhysicalLayer is
    | Intracrate
    | Intracess
    | Ipc
    | NetworkLayer;
```

Four physical layers (the kernel side names the fourth variant
`BoundaryPhysicalLayer::Network`):

- **`Intracrate`** — inside a single Verum compilation unit.
  Crossing the boundary is a direct call.
- **`Intracess`** — inside a single OS process, across cogs or
  threads (for example via channels).
- **`Ipc`** — across two OS processes on the same host (Unix
  domain sockets, shared memory, or pipes).
- **`NetworkLayer`** — across hosts over a network protocol (TCP,
  UDP, TLS, QUIC, HTTP, gRPC, WebSocket, MQTT, AMQP). Network
  boundaries require `BoundaryInvariant.AuthenticatedFirst`
  (`AP-014`).

The physical layer constrains which `WireEncoding`s and
`BoundaryInvariant`s are appropriate. `Intracrate` boundaries
typically use `VerumNative` and `AllOrNothing`; `NetworkLayer`
boundaries require explicit serialisation, authentication, and
backpressure discipline.

## 6. The `Shape.preserves` field

In `@arch_module(...)`, a cog declares the boundary invariants its
public surface preserves via the `preserves` field:

```verum
@arch_module(
    preserves: [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
)
module my_app.api.handler;
```

The `preserves` field is the checkable invariant claim carried on
`ModuleShape` (kernel `Shape.preserves`). Full `Boundary` records
(including `messages_in`, `messages_out`, `capability_handoff`,
`wire_encoding`, and `physical_layer`) live in
`core.architecture.types.Boundary` and feed the kernel's
`DiagnosticContext` boundary checks (`boundary_invariant_status`,
`dangling_message_types`, and `network_boundaries_without_auth`).

## 7. The boundary check in action

A worked example of the `AP-012 InvariantViolation` contract enforced by
`verum_kernel::arch_anti_pattern` (note that `phase_ats_v` and
`verum audit --arch-corpus` do not yet populate
`boundary_invariant_status` from body walks — today this predicate is
exercised via `arch_probe` and kernel unit tests). The cog declares
`AuthenticatedFirst`:

```verum
@arch_module(preserves: [BoundaryInvariant.AuthenticatedFirst])
module my_app.api.handler;

public fn handle_request(req: &Request) -> Response {
    log.info(f"received: {req.body}");           // reads body before auth
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {                    // auth check AFTER read
        return Response.new(StatusCode.new(401));
    }
    process(req)
}
```

Inspecting the handler shows payload access before authentication:

1. `log.info(f"received: {req.body}")` observes `req.body` before
   authentication completes.
2. `validate_auth(auth)` runs only afterwards.

Diagnostic shape (`AP-012 InvariantViolation`, using `help:` for the
suggested remediation):

```text
error: [ATS-V ATS-V-AP-012] InvariantViolation (in `my_app.api.handler`): 1 boundary invariant(s) declared but not preserved: api.handler::AuthenticatedFirst
  --> src/handler.vr:8:5
   |
 8 |     log.info(f"received: {req.body}");
   |     ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ inbound payload read before validate_auth
   |
note: A `@arch_module(preserves: [...])` declaration is a load-bearing claim.
help: Either remove the invariant from `preserves` or move authentication before any access to req.body.
```

Fixed code:

```verum
public fn handle_request(req: &Request) -> Response {
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {
        return Response.new(StatusCode.new(401));
    }
    log.info(f"received: {req.body}");           // now after auth
    process(req)
}
```

## 8. Capability transfer across the boundary

A capability crossing a boundary as a value is recorded in the
`Boundary.capability_handoff` slot and paired with
`MessageType.CapabilityTransfer(tag)`:

```verum
@arch_module(
    preserves: [BoundaryInvariant.AllOrNothing],
    exposes:   [Capability.Read(ResourceTag.Database("user_data"))],
)
module my_app.session_factory;

public fn create_session(user_id: UserId) -> SessionToken {
    SessionToken {
        owner:      user_id,
        capability: Capability.Read(ResourceTag.Database("user_data")),
    }
}
```

Three distinct anti-patterns guard boundary and composition handoffs:

- [`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)
  fires when a message crossing the boundary is absent from
  `messages_in` / `messages_out`.
- [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018)
  fires when a composed peer requires a capability absent from the
  provider's `exposes`.
- [`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
  fires when a multi-hop composition chain (`chain_length >= 2`)
  escalates privileges beyond the caller's declared scope.

## 9. Cross-format boundaries

When two cogs communicate across different `WireEncoding` values
(for example `WireEncoding.VerumNative` inside a service and
`WireEncoding.ProtoBuf("api_v1.proto")` at an external edge), each
side models its edge with a typed `Boundary` record and places the
conversion in an explicit boundary-translation module:

```verum
mount core.architecture.types.{
    Boundary,
    BoundaryInvariant,
    BoundaryPhysicalLayer,
    MessageType,
    WireEncoding,
};

public fn external_api_boundary() -> Boundary {
    Boundary {
        messages_in:        [MessageType.TypedMessage("Request", "api_v1.proto")],
        messages_out:       [MessageType.TypedMessage("Response", "api_v1.proto")],
        capability_handoff: [],
        invariants:         [
            BoundaryInvariant.AllOrNothing,
            BoundaryInvariant.AuthenticatedFirst,
        ],
        wire_encoding:      WireEncoding.ProtoBuf("api_v1.proto"),
        physical_layer:     BoundaryPhysicalLayer.NetworkLayer,
    }
}
```

Keeping wire encoding explicit on `Boundary` makes schema-version
pinning and `AuthenticatedFirst` obligations auditable without
introducing special-case syntax.

## 10. Machine-readable boundary rendering

Like every other primitive, `Boundary` serialises cleanly for audit
reports and chronicles:

```json
{
  "cog": "my_app.api.handler",
  "boundary": {
    "messages_in":  ["TypedMessage(\"Request\", \"http_v1.proto\")"],
    "messages_out": ["TypedMessage(\"Response\", \"http_v1.proto\")"],
    "capability_handoff": [],
    "invariants": ["AllOrNothing", "AuthenticatedFirst"],
    "wire_encoding": "ProtoBuf(\"http_v1.proto\")",
    "physical_layer": "NetworkLayer"
  }
}
```

This is the architectural type of the cog's edge, made
machine-readable.

## 11. Cross-references

- [Capability primitive](./capability.md) — what flows *through*
  the boundary's `capability_handoff` slot.
- [Composition primitive](./composition.md) — how boundaries
  compose across cogs.
- [Shape](./shape.md) — the aggregate carrier (`preserves`).
- [Anti-pattern AP-012 InvariantViolation](../anti-patterns/articulation.md#ap-012).
- [Anti-pattern AP-013 DanglingMessageType](../anti-patterns/articulation.md#ap-013).
- [Anti-pattern AP-014 UnauthenticatedCrossing](../anti-patterns/articulation.md#ap-014).
- [Anti-pattern AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018).
- [Anti-pattern AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022).
- [Three orthogonal axes](../orthogonality.md) — capability vs
  property vs context.
