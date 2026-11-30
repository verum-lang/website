---
sidebar_position: 5
title: HTTP/3 server push (RFC 9114 §4.6 + §7.2.5)
description: PUSH_PROMISE emission, push_id lifecycle, MAX_PUSH_ID budget, and CANCEL_PUSH.
---

# HTTP/3 server push — RFC 9114 §4.6 + §7.2.5

Server push lets the origin pre-emptively send resources the client
will need before it asks. Unlike HTTP/2 push (which was retired in
practice) HTTP/3 push is well-scoped: clients explicitly opt in via
`MAX_PUSH_ID`, server announces with `PUSH_PROMISE`, server opens a
push uni-stream per resource.

## Lifecycle

```
Client                    Server
──────                    ──────
MAX_PUSH_ID(n) ────────►                          ← raises budget
                        ◄──── PUSH_PROMISE(id,H)   ← announce on request stream
                        ◄──── push stream id=1   ← open uni (type 0x01)
                              [push_id][HEADERS][DATA...]
[optionally]
CANCEL_PUSH(id) ───────►                          ← reject outstanding push
                        ◄──── CANCEL_PUSH(id)    ← server declines
```

## PushEmitter (RFC 9114 §4.6)

`PushEmitter.new()` starts without a client grant. `reserve(headers)` returns
`PushError.BudgetExhausted` until the peer advertises a maximum push ID.
`grant(0)` permits exactly one reservation, for ID 0. Higher limits include
the advertised ID. Repeating a grant or passing a lower value preserves the
highest limit received.

A successful reservation exposes its ID through `id()`. Pass its `into_frame()`
result to `encode_frame` to write a PUSH_PROMISE on the request stream. The
frame carries the same ID and the QPACK header bytes supplied to `reserve`.
The interpreter encodes these frames. On macOS, a native call to `encode_frame`
can terminate the program with exit code 1, including for a one-byte DATA frame.

When a client cancels an ID, pass it to `mark_cancelled(id)` and consult
`is_cancelled(id)` before sending more data. `mark_client_goneaway(cap)`
rejects subsequent reservations at or above `cap`.

## PUSH_PROMISE frame (§7.2.5)

```
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..)   ← QPACK field section
}
```

Emitted on the *request stream* (not the push stream). The
`Push ID` identifies which subsequent push uni-stream carries the
response. `Encoded Field Section` is the QPACK wire for the
*request* headers the server is simulating.

## Push uni-stream body (§4.6)

```
[varint 0x01]                   ← stream type = Push Stream
[varint push_id]                ← matches the PUSH_PROMISE
[HEADERS frame]                 ← response status + response headers
[DATA frame × N]                ← response body
[optional TRAILERS]
```

## MAX_PUSH_ID frame (§7.2.7)

```
MAX_PUSH_ID Frame {
    Type (i) = 0x0D,
    Length (i),
    Max Push ID (i),
}
```

A client raises the ceiling by sending MAX_PUSH_ID. The server may use IDs
up to and including the advertised maximum.

## CANCEL_PUSH frame (§7.2.3)

```
CANCEL_PUSH Frame {
    Type (i) = 0x03,
    Length (i),
    Push ID (i),
}
```

Either peer may send: client to reject an outstanding promise; server
to retract one before it opens the push stream. If the server already
opened the stream, it resets with `H3_REQUEST_CANCELLED`.

## Configuration

A client can leave server push disabled by omitting MAX_PUSH_ID. A server
can skip a denied reservation and continue serving the original request.

## References

- `core/net/h3/push.vr`
- `vcs/specs/L2-standard/net/h3/push_emitter_typecheck.vr`
- `core/net/h3/frame.vr` — PUSH_PROMISE / CANCEL_PUSH / MAX_PUSH_ID
  encoders
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr` — PUSH_PROMISE
  + CANCEL_PUSH + MAX_PUSH_ID byte-exact
