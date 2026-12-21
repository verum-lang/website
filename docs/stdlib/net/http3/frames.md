---
sidebar_position: 2
title: HTTP/3 frames (RFC 9114 §7)
description: Byte-exact wire layout of every HTTP/3 frame type on request, response, and control streams.
---

# HTTP/3 frames — RFC 9114 §7

Every HTTP/3 frame has the common shape:

```
HTTP/3 Frame Format {
    Type (i),              ← QUIC varint
    Length (i),            ← QUIC varint: payload byte-count
    Frame Payload (..),
}
```

Frames are carried on:

- **Control stream** — unidirectional stream with stream-type prefix `0x00`
  opened once by each peer; carries `SETTINGS`, `CANCEL_PUSH`, `GOAWAY`, and
  `MAX_PUSH_ID`.
- **Request / response streams** — client-initiated bidirectional QUIC streams
  (stream IDs `4 × N`, up to `2⁶² − 4`); carry `DATA`, `HEADERS`, and
  (server → client) `PUSH_PROMISE`.
- **Push stream** — server-initiated unidirectional stream with stream-type
  prefix `0x01` followed by the `push_id` varint; carries `HEADERS` and `DATA`.

Both Type and Length are QUIC variable-length integers (RFC 9000 §16). Unknown
frame types on request or control streams MUST be ignored (RFC 9114 §7.2.8).
GREASE frame types `0x1F × N + 0x21` from RFC 8701 exercise that discipline.

## Frame catalogue

| Type | Name | Control | Request | Semantics |
|-----:|------|:-------:|:-------:|-----------|
| 0x00 | `DATA` | — | ✓ | Body byte stream |
| 0x01 | `HEADERS` | — | ✓ | QPACK-encoded field section |
| 0x03 | `CANCEL_PUSH` | ✓ | — | Reject a server push (`push_id` varint) |
| 0x04 | `SETTINGS` | ✓ | — | Parameter list `(id, value)` varint pairs |
| 0x05 | `PUSH_PROMISE` | — | ✓ | Server push announce (`push_id` + headers) |
| 0x07 | `GOAWAY` | ✓ | — | Graceful shutdown (`stream_id` or `push_id`) |
| 0x0D | `MAX_PUSH_ID` | ✓ | — | Raise push budget (`max_push_id`) |
| any | `ReservedFrame` | both | both | Pass-through; ignored per RFC 9114 §7.2.8 |

In `core.net.h3.frame`, `encode_frame(&H3Frame, &mut List<Byte>)` and
`decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>` serialize
and parse the `H3Frame` sum type (`DataFrame`, `HeadersFrame`,
`CancelPushFrame`, `SettingsFrame`, `PushPromiseFrame`, `GoawayFrame`,
`MaxPushIdFrame`, `ReservedFrame`). Decode errors surface as `H3FrameError`
(`Truncated`, `VarintFailure`, or `InvalidValue(Text)`).

## SETTINGS frame body (§7.2.4)

```
SETTINGS Frame {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

Registered identifiers (`core.net.h3.frame` and `core.net.h3.settings`):

| ID | Name | Default | RFC |
|---:|------|--------:|-----|
| 0x01 | `QPACK_MAX_TABLE_CAPACITY` | 0 | RFC 9204 §5 |
| 0x06 | `MAX_FIELD_SECTION_SIZE` | Unspecified | RFC 9114 §7.2.4.1 |
| 0x07 | `QPACK_BLOCKED_STREAMS` | 0 | RFC 9204 §5 |
| 0x08 | `ENABLE_CONNECT_PROTOCOL` | 0 (off) | RFC 9220 |
| 0x33 | `H3_DATAGRAM` | 0 (off) | RFC 9297 |

`H3Settings.defaults()` omits identifier `0x06`. To advertise a finite
maximum uncompressed field-section size, call `with_field_section_limit(n)`.
Zero is encoded explicitly. Values above `2⁶² − 1` (`QUIC_VARINT_MAX`) return
`H3Error.SettingOutOfRange` because they cannot fit in a QUIC variable-length
integer. `field_section_limit()` returns `Maybe.None` when the peer omitted
the setting and `Maybe.Some(n)` when it supplied a value. Unknown identifiers
are preserved in `H3Settings.extras`.
See [RFC 9114 §4.2.2](https://www.rfc-editor.org/rfc/rfc9114#section-4.2.2).

Byte-exact `SETTINGS` with `qpack_max_table_capacity=4`,
`max_field_section_size=8`:

```
[0x04]        ← SETTINGS type
[0x04]        ← length = 4
[0x01 0x04]   ← qpack_max_table_capacity = 4
[0x06 0x08]   ← max_field_section_size = 8
```

See [`frame_encode_kat`](#references) and
[`settings_codepoints`](#references).

## Frame legality (§7.2)

| Frame | On control | On request | On push |
|-------|:---:|:---:|:---:|
| `DATA` | ✗ | ✓ | ✓ |
| `HEADERS` | ✗ | ✓ | ✓ |
| `CANCEL_PUSH` | ✓ | ✗ | ✗ |
| `SETTINGS` | first only | ✗ | ✗ |
| `PUSH_PROMISE` | ✗ | ✓ (server → client) | ✗ |
| `GOAWAY` | ✓ | ✗ | ✗ |
| `MAX_PUSH_ID` | ✓ | ✗ | ✗ |
| `ReservedFrame` | ✓ | ✓ | ✓ |

The `H3Frame` type exposes two predicate methods:

```verum
implement H3Frame {
    public fn is_control_stream_legal(&self) -> Bool;
    public fn is_request_stream_legal(&self) -> Bool;
}
```

An illegal frame on the wrong stream produces
`H3Error.UnexpectedFrame { on_stream_kind, frame_type }` (and a duplicate
`SETTINGS` frame produces `H3Error.SettingsRepeat`); both map to the wire
application code `H3ErrorCode.H3_FRAME_UNEXPECTED` (`0x0105`).

## Connection establishment

Each peer opens its control stream by writing the stream-type prefix (varint
`0x00` for control), followed immediately by a `SETTINGS` frame:

```
[0x00]                                ← control stream type (varint)
[0x04] [len] [settings entries...]    ← SETTINGS frame
[further control frames...]
```

Other unidirectional stream types (`UniStreamType`, encoded/decoded by
`encode_stream_type` and `decode_stream_type`):

- **Push stream** — type `0x01` (followed by `push_id` varint, server-initiated)
- **QPACK encoder stream** — type `0x02`
- **QPACK decoder stream** — type `0x03`

Each endpoint emits its own control, encoder, and decoder unidirectional
streams. See [QPACK](./qpack).

## Server push flow

The client permits push by advertising `MAX_PUSH_ID`; the server sends a
`PUSH_PROMISE` on a request stream referencing a pushed-resource `push_id`,
then opens a push unidirectional stream carrying the response headers and body.

`PUSH_PROMISE` wire layout:

```
[0x05]                          ← type
[length]                        ← varint: push_id_len + encoded_headers_len
[push_id]                       ← varint
[encoded_headers ...]           ← QPACK field section
```

Flow control:

- `CANCEL_PUSH(push_id)` — either side rejects an outstanding push.
- `MAX_PUSH_ID(id)` — client raises the server's push allowance.

See [server push](./server-push).

## GOAWAY

Graceful-shutdown signal on the control stream. Payload is a single
varint:

- **From server:** the last client-initiated request `stream_id` the server
  will process.
- **From client:** the last `push_id` the client will accept.

Further streams above that identifier are rejected with
`H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## References

- `core/net/h3/frame.vr`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/h3/frame_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/frame_type_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/settings_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/frame_qpack_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/h3_error_variants.vr`
