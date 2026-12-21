---
sidebar_position: 5
title: HTTP/3 server push (RFC 9114 §4.6 + §7.2.5)
description: PUSH_PROMISE emission, push_id lifecycle, MAX_PUSH_ID budget, and CANCEL_PUSH.
---

# HTTP/3 server push — RFC 9114 §4.6 + §7.2.5

Server push lets an origin preemptively send responses the client will need
before the client requests them. HTTP/3 scopes server push explicitly:
clients opt in by advertising a `MAX_PUSH_ID` ceiling, the server announces
a push with `PUSH_PROMISE` on an existing request stream, and the server
delivers the pushed response on a dedicated unidirectional push stream.

## Lifecycle

```
Client                    Server
──────                    ──────
MAX_PUSH_ID(n) ────────►                          ← raises budget
                        ◄──── PUSH_PROMISE(id,H)   ← announce on request stream
                        ◄──── push stream (id)   ← open uni (type 0x01)
                              [push_id][HEADERS][DATA...]
[optionally]
CANCEL_PUSH(id) ───────►                          ← reject outstanding push
                        ◄──── CANCEL_PUSH(id)    ← server declines
```

## PushEmitter (RFC 9114 §4.6)

`core.net.h3.push` (re-exported by `core.net.h3.*`) provides `PushEmitter`,
`PushReservation`, `PushError`, and `PUSH_STREAM_TYPE`.

`PushEmitter.new()` starts without a client grant. Calling `reserve(headers)`
before any grant returns `PushError.BudgetExhausted { requested, limit }`.
`grant(0)` permits a single reservation for push ID `0`; higher limits are
inclusive of the advertised ID. Repeating a grant or passing a lower value
preserves the highest limit already received.

A successful `reserve(encoded_headers)` returns a `PushReservation`:

- `id(&self) -> UInt64` returns the allocated push ID.
- `into_frame(self) -> H3Frame` returns an `H3Frame.PushPromiseFrame` holding
  the push ID and the QPACK-encoded request headers supplied to `reserve`.

Pass the resulting frame to `core.net.h3.frame.encode_frame(&frame, &mut out)`
to serialize the `PUSH_PROMISE` on the originating request stream:

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

let mut emitter = PushEmitter.new();
emitter.grant(3_u64);

let headers: List<Byte> = [0xD1_u8]; // QPACK indexed :method GET
let reservation = emitter.reserve(headers)?;
let push_id = reservation.id();

let promise = reservation.into_frame();
let mut wire: List<Byte> = List.new();
encode_frame(&promise, &mut wire);
```

When a client cancels a push ID, record it with `mark_cancelled(push_id)` and
check `is_cancelled(push_id)` before opening or writing to the push stream.
`mark_client_goneaway(max_push_id)` records a client `GOAWAY` threshold so
subsequent reservations at or above `max_push_id` fail with
`PushError.ClientGoneAway`. `PushError` also defines `AlreadyCancelled(UInt64)`
for callers enforcing cancellation checks at the integration layer.

`PushEmitter` manages the server-side push-ID budget, cancellation set, and
`GOAWAY` ceiling locally; `H3Connection` accepts `CANCEL_PUSH` and
`MAX_PUSH_ID` frames on the control stream, while opening and writing push
unidirectional streams end-to-end is driven by the caller or server
integration layer.

## PUSH_PROMISE frame (§7.2.5)

```
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..)   ← QPACK field section
}
```

Emitted on the *request stream* (not the push stream). The `Push ID`
identifies which unidirectional push stream carries the response.
`Encoded Field Section` is the QPACK field section for the *request* headers
the server is simulating.

## Push uni-stream body (§4.6)

```
[varint 0x01]                   ← stream type = Push Stream
[varint push_id]                ← matches the PUSH_PROMISE
[HEADERS frame]                 ← response status + response headers
[DATA frame × N]                ← response body
[optional TRAILERS]
```

`core.net.h3.push.PUSH_STREAM_TYPE` defines the stream-type byte `0x01_u8`.
`core.net.h3.frame` also provides `STREAM_TYPE_PUSH`,
`UniStreamType.PushStream(UInt64)`, `encode_stream_type`, and
`decode_stream_type` for framing and parsing the unidirectional stream prefix.

## MAX_PUSH_ID frame (§7.2.7)

```
MAX_PUSH_ID Frame {
    Type (i) = 0x0D,
    Length (i),
    Max Push ID (i),
}
```

A client raises the ceiling by sending `H3Frame.MaxPushIdFrame(id)` on its
control stream. The server may use push IDs up to and including the advertised
maximum.

## CANCEL_PUSH frame (§7.2.3)

```
CANCEL_PUSH Frame {
    Type (i) = 0x03,
    Length (i),
    Push ID (i),
}
```

Either peer may send `H3Frame.CancelPushFrame(push_id)`: the client to reject
an outstanding promise, or the server to retract one before opening the push
stream. If the server has already opened the stream, it resets the stream with
`H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Configuration

A client leaves server push disabled by omitting `MAX_PUSH_ID`. A server can
ignore a `PushError.BudgetExhausted` or `PushError.ClientGoneAway` reservation
error and continue serving the original request without pushing.

## References

- `core/net/h3/push.vr`
- `vcs/specs/L2-standard/net/h3/push_emitter_typecheck.vr`
- `core/net/h3/frame.vr` — `PUSH_PROMISE` / `CANCEL_PUSH` / `MAX_PUSH_ID`
  and `UniStreamType` encoders
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr` — `PUSH_PROMISE` +
  `CANCEL_PUSH` + `MAX_PUSH_ID` byte-exact KAT
