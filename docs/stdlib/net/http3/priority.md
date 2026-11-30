---
sidebar_position: 4
title: HTTP priority (RFC 9218)
description: Structured-header Priority value, PRIORITY_UPDATE frames, and scheduler integration.
---

# HTTP priority — RFC 9218

RFC 9218 defines a small, cross-version priority scheme that
supersedes the HTTP/2 stream-dependency tree. The same scheme applies
to HTTP/2 (RFC 9113 §5.3.2) and HTTP/3 (this module).

## Typed priority

`H3Priority.default()` returns urgency 3 with incremental delivery disabled.
`H3Priority.new(urgency, incremental)` clamps urgency to 7, with 0 the
highest priority. Use `urgency()` and `is_incremental()` to read the values.

## Priority header (§4)

Wire form is a Structured Field dictionary emitted in the request or
response headers:

```
priority: u=3, i
priority: u=0               ← highest urgency, non-incremental
priority: u=6, i=?0         ← explicit "not incremental"
```

Parser:

```verum
mount core.net.h3.priority.{H3Priority, parse_header, encode_header};

let p = parse_header("u=0, i".as_bytes()).unwrap();
assert(p.urgency() == 0_u8);
assert(p.is_incremental());

let hdr_value = encode_header(&p);       // encoded header bytes
```

Silent-tolerance rules (§4.2):

- Unknown dictionary keys are ignored.
- `parse_header` rejects out-of-range urgency. Weft’s `PrioritySlot` uses its
  default when parsing fails. Use `is_explicit()` to check whether a parsed
  value was used and `into_h3_priority()` to obtain that value.
- Missing keys fall back to defaults.

See [`priority_rfc9218`](#references).

## PRIORITY_UPDATE frame (§7)

Clients and servers can update priority of an outstanding stream or
push at any time via a control-stream frame:

```
PRIORITY_UPDATE (request streams) — frame type 0xF0700
PRIORITY_UPDATE (push IDs)        — frame type 0xF0701

Frame Payload {
    Prioritized Element ID (i),     ← stream_id or push_id
    Priority Field Value (..)       ← Structured-Header bytes
}
```

The frame types are greased-size varints (≥ 4 bytes on the wire)
signalling "extension, may be absent" .8.

ADT:

```verum
public type PriorityUpdate is {
    target: PriorityUpdateTarget,   // Request(stream_id) | Push(push_id)
    field_value: List<Byte>,        // the raw Priority field-value
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}

public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701;
```

## SETTINGS interaction

Servers advertise `SETTINGS_NO_RFC7540_PRIORITIES = 0x09` (value 1)
to indicate they've disabled the legacy HTTP/2 stream-dependency tree
and rely solely on RFC 9218. Clients MAY skip emitting
`HEADERS.stream_dependency` when this setting is set.

## Scheduler integration

The priority layer is *parsing only* — it does NOT implement
send-ordering. The actual scheduler lives in `core.net.h3.server` /
`client`. This module hands typed `H3Priority` values to the
send-queue, which consumes them via a comparator:

```
1. Lower urgency sends first.
2. Within same urgency, non-incremental sends before incremental.
3. Within same urgency + incremental, round-robin.
```

## References

- `core/net/h3/priority.vr`
- `vcs/specs/L2-standard/net/h3/priority_rfc9218.vr`
- `vcs/specs/L2-standard/net/h3/priority_typecheck.vr`
