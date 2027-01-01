---
sidebar_position: 4
title: HTTP priority (RFC 9218)
description: Typed H3Priority values, Structured-Header Priority parsing, PRIORITY_UPDATE frames, and scheduler ordering.
status: partial
status_detail: "RFC 9218 priority parsing, encoding, and PRIORITY_UPDATE types in core.net.h3.priority carry partial interpreter conformance coverage in core-tests/net/h3/priority; native AOT parity is tracked separately."
---

# HTTP priority — RFC 9218

RFC 9218 defines a cross-version HTTP prioritization scheme superseding the deprecated HTTP/2 dependency tree. `core.net.h3.priority` provides the wire parser, encoder, typed `H3Priority` model, and `PRIORITY_UPDATE` frame data structures.

## Quick start {#quick-start}

```verum
mount core.net.h3.priority.{
    H3Priority, PriorityUpdate, PriorityUpdateTarget,
    parse_header, encode_header,
};

fn main() {
    // Parse a Structured Field Priority header and compare against the RFC default (u=3, i=false).
    let urgent = parse_header("u=0, i".as_bytes()).unwrap();
    assert_eq(urgent.urgency(), 0_u8);
    assert(urgent.is_incremental());
    assert(urgent.beats(&H3Priority.default()));

    // Canonical wire encoding round-trips cleanly.
    let wire = encode_header(&urgent);
    let reparsed = parse_header(wire.as_slice()).unwrap();
    assert_eq(reparsed.urgency(), 0_u8);

    // Out-of-range urgency clamps to MAX_URGENCY (7); PRIORITY_UPDATE embeds the header bytes.
    let bg = H3Priority.new(99_u8, false);
    assert_eq(bg.urgency(), 7_u8);
    let upd = PriorityUpdate.with_priority(PriorityUpdateTarget.RequestStream(4_u64), &urgent);
    assert_eq(upd.priority().unwrap().urgency(), 0_u8);
    print(f"h3 priority ok: wire={wire.len()}B\n");
}
```

## `H3Priority`

`DEFAULT_URGENCY` is `3_u8` and `MAX_URGENCY` is `7_u8`.

- `H3Priority.default()` returns urgency `3_u8` with incremental delivery `false`.
- `H3Priority.new(urgency: UInt8, incremental: Bool)` clamps `urgency > 7_u8` to `7_u8` (`0_u8` is highest urgency; `7_u8` is background).
- `p.urgency() -> UInt8` and `p.is_incremental() -> Bool` read the private fields.
- `p.beats(&other) -> Bool` defines the scheduler preference order: lower urgency wins; at equal urgency, non-incremental (`false`) beats incremental (`true`).

### API summary {#api-summary}

| Symbol | Signature / Role | Behaviour |
|---|---|---|
| `H3Priority.default()` | `() -> H3Priority` | Returns RFC 9218 default urgency `3_u8`, `incremental = false`. |
| `H3Priority.new(u, inc)` | `(UInt8, Bool) -> H3Priority` | Clamps urgency above `7_u8` (`MAX_URGENCY`) down to `7_u8`. |
| `p.urgency()` / `p.is_incremental()` | `(&self) -> UInt8` / `Bool` | Read-only accessors over the private priority fields. |
| `p.beats(&other)` | `(&self, &H3Priority) -> Bool` | Strict scheduler preference (`u` lower first, then non-incremental). |
| `parse_header(bytes)` | `(&[Byte]) -> Result<H3Priority, PriorityParseError>` | Parses RFC 9218 Structured Field dictionary (`u=0..7`, `i`, `i=?0/?1`). |
| `encode_header(&p)` | `(&H3Priority) -> List<Byte>` | Encodes canonical `Priority` header value bytes (`u=<d>`, plus `, i` when incremental). |
| `PriorityUpdate.with_priority(target, &p)` | `(PriorityUpdateTarget, &H3Priority) -> PriorityUpdate` | Builds a `PRIORITY_UPDATE` payload targeting a request stream or push ID. |
| `update.priority()` | `(&self) -> Result<H3Priority, PriorityParseError>` | Decodes the embedded `field_value` back into `H3Priority`. |

## `Priority` header (§4)

The wire header is a Structured Field dictionary:

```text
priority: u=3, i
priority: u=0               // highest urgency, non-incremental
priority: u=6, i=?0         // explicit non-incremental
```

Use `parse_header` and `encode_header` to round-trip header values (see [Quick start](#quick-start)).

### Parsing rules (`parse_header`)

- Omitted `u` or `i` keys default to `urgency = 3_u8` and `incremental = false`.
- Single-digit urgency values outside `0..=7` (`u=8`, `u=9`) return `PriorityParseError.UrgencyOutOfRange(Int)`.
- Supports the compact RFC 9218 subset (`u=<digit>`, `i`, `i=?1`, `i=?0`, comma/whitespace separators); unknown keys or malformed tokens return `PriorityParseError.Malformed`.
- Weft's `core.net.weft.h3_priority` exposes the free function `extract(&req)` alongside `PrioritySlot.from_header_value(bytes)`, falling back to `PrioritySlot.default()` whenever the header is absent or fails parsing, with `is_explicit()`, `into_h3_priority()`, and `before(&other)`.

## `PRIORITY_UPDATE` frame (§7)

Clients and servers can reprioritize an active stream or push on the control stream via RFC 9218 extension frame types `0xF0700` (request streams) and `0xF0701` (push IDs):

```verum
public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700_u64;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701_u64;

public type PriorityUpdateTarget is
      RequestStream(UInt64)
    | PushId(UInt64);

public type PriorityUpdate is {
    target: PriorityUpdateTarget,
    field_value: List<Byte>,
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}
```

HTTP/3 has no RFC 7540 dependency tree, so `core.net.h3.frame` does not reserve a dedicated constant for HTTP/2's `SETTINGS_NO_RFC7540_PRIORITIES` (`0x09`); any peer-supplied `0x09` entry is preserved inside `H3Settings` (observable via `to_entries(&self)`; the underlying `extras` field is private).

## Scheduler integration

`core.net.h3.priority` models and parses priority signals without performing send-queue reordering itself. `core.net.h3.server` and `core.net.h3.client` currently emit responses in completion order; schedulers and Weft middleware consume `H3Priority.beats(&other)` or `PrioritySlot.before(&other)` explicitly:

1. Lower urgency transmits first.
2. Within the same urgency, non-incremental streams transmit before incremental streams.
3. Ties between equal urgency and incremental flag are broken by the caller's scheduler policy (for example, round-robin).

## See also

- [`core.net.h3` overview](/docs/stdlib/net/http3/) — module map and conformance status.
- [HTTP/3 frames](/docs/stdlib/net/http3/frames) — control-stream extension frames.
- [`core.net.weft`](/docs/stdlib/net/weft/overview) — `core.net.weft.h3_priority.PrioritySlot` integration.
