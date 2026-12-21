---
sidebar_position: 4
title: HTTP priority (RFC 9218)
description: Structured-header Priority value, PRIORITY_UPDATE frames, and scheduler integration.
---

# HTTP priority — RFC 9218

RFC 9218 defines a small, cross-version priority scheme that
supersedes the HTTP/2 stream-dependency tree. The same scheme applies
to HTTP/2 (RFC 9113 §5.3.2) and HTTP/3 (`core.net.h3.priority`).

## Typed priority

`DEFAULT_URGENCY` is `3_u8` and `MAX_URGENCY` is `7_u8`.
`H3Priority.default()` returns urgency `3_u8` with incremental delivery
disabled (`false`). `H3Priority.new(urgency, incremental)` clamps urgency
above `7_u8` to `7_u8`, with `0_u8` the highest priority and `7_u8` for
background traffic. Use `urgency()` and `is_incremental()` to read the values,
and `beats(&other)` to compare two priorities (lower urgency wins; ties favor
non-incremental traffic).

## Priority header (§4)

The wire form is a Structured Field dictionary emitted in request or
response headers:

```
priority: u=3, i
priority: u=0               ← highest urgency, non-incremental
priority: u=6, i=?0         ← explicit "not incremental"
```

Parser and encoder:

```verum
mount core.net.h3.priority.{H3Priority, parse_header, encode_header};

fn roundtrip_priority() {
    let p = parse_header("u=0, i".as_bytes()).unwrap();
    assert(p.urgency() == 0_u8);
    assert(p.is_incremental());

    let hdr_value = encode_header(&p);       // encoded header bytes
    assert(parse_header(hdr_value.as_slice()).unwrap().urgency() == 0_u8);
}
```

Parsing rules in `core.net.h3.priority.parse_header`:

- Missing `u` or `i` keys fall back to the RFC 9218 defaults (`urgency = 3_u8`,
  `incremental = false`).
- Single-digit urgency values outside `0..=7` (`u=8`, `u=9`) return
  `PriorityParseError.UrgencyOutOfRange(Int)`.
- The parser implements the minimal RFC 9218 subset (`u=<digit>`, `i`, `i=?1`,
  `i=?0`, and whitespace-separated commas); unknown dictionary keys or
  malformed tokens return `PriorityParseError.Malformed`.
- Weft's `core.net.weft.h3_priority.PrioritySlot` (`extract(&req)` /
  `PrioritySlot.from_header_value(bytes)`) falls back to `PrioritySlot.default()`
  whenever the header is absent or `parse_header` fails. Use `is_explicit()` to
  check whether a parsed header was used, `into_h3_priority()` to obtain the
  `H3Priority`, and `before(&other)` to compare slots.

See [`priority_rfc9218`](#references).

## PRIORITY_UPDATE frame (§7)

Clients and servers can update the priority of an outstanding stream or
push at any time via a control-stream frame:

```
PRIORITY_UPDATE (request streams) — frame type 0xF0700
PRIORITY_UPDATE (push IDs)        — frame type 0xF0701

Frame Payload {
    Prioritized Element ID (i),     ← stream_id or push_id
    Priority Field Value (..)       ← Structured-Header bytes
}
```

The frame types are 4-byte QUIC variable-length integers signalling an
extension frame that peers may ignore when unsupported (RFC 9114 §7.2.8).

Types and constants in `core.net.h3.priority`:

```verum
public type PriorityUpdateTarget is
      RequestStream(UInt64)
    | PushId(UInt64);

public type PriorityUpdate is {
    target: PriorityUpdateTarget,
    field_value: List<Byte>,        // raw Priority field-value bytes
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}

public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700_u64;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701_u64;
```

## SETTINGS interaction

RFC 9218 §5.1 defines `SETTINGS_NO_RFC7540_PRIORITIES` (`0x09`, value `1`) for
HTTP/2 peers to signal that the legacy RFC 7540 stream-dependency tree is
disabled in favor of RFC 9218. HTTP/3 has no RFC 7540 stream-dependency tree,
so `core.net.h3.frame` does not define a dedicated constant for `0x09`; any
peer-advertised `0x09` entry passes through in `H3Settings.extras`.

## Scheduler integration

`core.net.h3.priority` is a wire codec and priority model — it does not
perform send-queue scheduling itself. Ordering is expressed by
`H3Priority.beats(&other)` (and wrapped for Weft handlers by
`PrioritySlot.before(&other)`):

```
1. Lower urgency sends first.
2. Within the same urgency, non-incremental sends before incremental.
3. Ties between equal urgency and incremental flag are left to the scheduler (e.g. round-robin).
```

`core.net.h3.server` and `core.net.h3.client` currently emit responses in
completion order and do not reorder outbound streams by `H3Priority`
automatically; schedulers and Weft layers consume `H3Priority` / `PrioritySlot`
explicitly.

## References

- `core/net/h3/priority.vr`
- `vcs/specs/L2-standard/net/h3/priority_rfc9218.vr`
- `vcs/specs/L2-standard/net/h3/priority_typecheck.vr`
