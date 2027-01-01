---
sidebar_position: 5
title: HTTP/3 server push (RFC 9114 §4.6 + §7.2.5)
description: PushEmitter budget tracking, PUSH_PROMISE emission, push stream framing, MAX_PUSH_ID, and CANCEL_PUSH.
status: partial
status_detail: "PushEmitter, PushReservation, and push frame codecs in core.net.h3.{push, frame} carry partial interpreter conformance coverage in core-tests/net/h3/push and core-tests/net/h3/frame; native AOT parity is tracked separately."
---

# HTTP/3 server push — RFC 9114 §4.6 + §7.2.5

HTTP/3 server push is strictly opt-in: a client advertises a push budget via `MAX_PUSH_ID`, the server reserves and announces a push via `PUSH_PROMISE` on an existing request stream, and the server delivers the pushed response on a dedicated unidirectional push stream (`0x01`).

## Quick start {#quick-start}

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

fn main() {
    let mut emitter = PushEmitter.new();
    let headers: List<Byte> = [0xD1_u8]; // QPACK indexed :method GET

    // Before a client MAX_PUSH_ID grant, reservations fail with BudgetExhausted.
    assert(emitter.reserve(headers.clone()) is Result.Err(PushError.BudgetExhausted { .. }));

    // Grant inclusive push IDs 0..=1, reserve ID 0, and encode its PUSH_PROMISE frame.
    emitter.grant(1_u64);
    let reservation = emitter.reserve(headers.clone()).unwrap();
    assert_eq(reservation.id(), 0_u64);

    let promise = reservation.into_frame();
    let mut wire: List<Byte> = List.new();
    encode_frame(&promise, &mut wire);
    assert(wire.len() > 0);

    // Track CANCEL_PUSH and client GOAWAY ceilings.
    emitter.mark_cancelled(1_u64);
    assert(emitter.is_cancelled(1_u64));
    emitter.mark_client_goneaway(1_u64);
    assert(emitter.reserve(headers) is Result.Err(PushError.ClientGoneAway));
    print(f"h3 push ok: {wire.len()}B\n");
}
```

## Lifecycle

```text
Client                    Server
------                    ------
MAX_PUSH_ID(n) --------->                           // raises inclusive budget
                        <----- PUSH_PROMISE(id, H)  // announced on request stream
                        <----- push uni-stream (id) // type 0x01 + push_id + HEADERS + DATA
[optionally]
CANCEL_PUSH(id) -------->                           // reject outstanding push
                        <----- CANCEL_PUSH(id)      // server retracts push
```

## `PushEmitter` (`core.net.h3.push`)

`core.net.h3.push` (re-exported by `core.net.h3`) provides `PushEmitter`, `PushReservation`, `PushError`, and `PUSH_STREAM_TYPE` (`0x01_u8`).

### API summary {#api-summary}

| Symbol | Signature / Role | Behaviour |
|---|---|---|
| `PUSH_STREAM_TYPE` | `UInt8 = 0x01_u8` | Unidirectional push stream prefix byte (RFC 9114 §6.2.2; `Byte` aliases `UInt8`). |
| `PushEmitter.new()` | `() -> PushEmitter` | Creates an emitter with no push budget until `grant(...)` is called. |
| `emitter.grant(max_id)` | `(&mut self, UInt64)` | Raises the inclusive `MAX_PUSH_ID` ceiling (never lowers an existing grant). |
| `emitter.reserve(headers)` | `(&mut self, List<Byte>) -> Result<PushReservation, PushError>` | Allocates the next push ID within budget or returns `BudgetExhausted` / `ClientGoneAway`. |
| `emitter.mark_cancelled(id)` / `is_cancelled(id)` | `(&mut self, UInt64)` / `(&self, UInt64) -> Bool` | Tracks `CANCEL_PUSH` frames before opening push streams. |
| `emitter.mark_client_goneaway(max_id)` | `(&mut self, UInt64)` | Caps future reservations at peer `GOAWAY` push-ID limit. |
| `reservation.id()` / `into_frame()` | `(&self) -> UInt64` / `(self) -> H3Frame` | Reads the reserved push ID or converts into `H3Frame.PushPromiseFrame`. |

- `PushEmitter.new()` starts with no client grant; calling `reserve(headers)` before a grant returns `PushError.BudgetExhausted { requested, limit }`.
- `grant(max_id)` sets an inclusive ceiling (`grant(0_u64)` permits push ID `0`). Lower or duplicate grants preserve the highest limit received.
- `reserve(encoded_headers)` returns `Result<PushReservation, PushError>`, exposing `id(&self) -> UInt64` and `into_frame(self) -> H3Frame` (producing `H3Frame.PushPromiseFrame`; see [Quick start](#quick-start)).
- Record client cancellations with `mark_cancelled(push_id)` and test with `is_cancelled(push_id)` before opening a push stream.
- Record client `GOAWAY` limits with `mark_client_goneaway(max_push_id)` so subsequent reservations at or above `max_push_id` return `PushError.ClientGoneAway`. `PushError.AlreadyCancelled(UInt64)` is available for integration-layer cancellation enforcement.
- `PushEmitter` tracks push budgets, cancellations, and `GOAWAY` ceilings locally; `H3Connection.on_control_frame` currently accepts `MAX_PUSH_ID` and `CANCEL_PUSH` as no-ops without updating push state, so wiring `PushEmitter` and opening/writing push unidirectional streams end-to-end is handled by the server integration layer.

## Wire framing

### `PUSH_PROMISE` (`0x05`, §7.2.5)

```text
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..),   // QPACK-encoded simulated request headers
}
```

### Push unidirectional stream (§4.6)

```text
[varint 0x01]                     // STREAM_TYPE_PUSH / PUSH_STREAM_TYPE
[varint push_id]                  // matches PUSH_PROMISE
[HEADERS frame]                   // pushed response status + headers
[DATA frame * N]                  // pushed response body
[optional trailing HEADERS]
```

`core.net.h3.frame` provides `STREAM_TYPE_PUSH`, `UniStreamType.PushStream(UInt64)`, `encode_stream_type`, and `decode_stream_type`.

### `MAX_PUSH_ID` (`0x0D`) and `CANCEL_PUSH` (`0x03`)

- **`H3Frame.MaxPushIdFrame(id)`**: sent by the client on its control stream to permit push IDs up to and including `id`. Omitting `MAX_PUSH_ID` leaves server push disabled.
- **`H3Frame.CancelPushFrame(push_id)`**: sent by either peer to cancel an outstanding push. If the server has already opened the push stream, it resets that stream with `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## See also

- [`core.net.h3` overview](/docs/stdlib/net/http3/) — module map and conformance status.
- [HTTP/3 frames](/docs/stdlib/net/http3/frames) — control-stream and unidirectional stream types.
- [QPACK](/docs/stdlib/net/http3/qpack) — encoding simulated request headers for `PUSH_PROMISE`.
