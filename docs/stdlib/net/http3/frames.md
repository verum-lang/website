---
sidebar_position: 2
title: HTTP/3 frames (RFC 9114 §7)
description: Wire layout of every HTTP/3 frame type, stream legality rules, SETTINGS identifiers, unidirectional stream prefixes, and GOAWAY semantics.
status: partial
status_detail: "HTTP/3 frame codecs and stream-type helpers are implemented in core.net.h3.{frame, settings} and carry partial interpreter conformance coverage in core-tests/net/h3/frame, core-tests/net/h3/settings, and core-tests/net/h3; native AOT parity is tracked separately."
---

# HTTP/3 frames — RFC 9114 §7

Every HTTP/3 frame shares the RFC 9114 §7.1 wire format:

```text
HTTP/3 Frame Format {
    Type (i),              // QUIC variable-length integer
    Length (i),            // QUIC variable-length integer: payload byte length
    Frame Payload (..),
}
```

Frames travel on three QUIC stream categories:

- **Control stream** — unidirectional stream prefixed with stream type `0x00`, opened once per peer; carries `SETTINGS`, `CANCEL_PUSH`, `GOAWAY`, and `MAX_PUSH_ID`.
- **Request / response streams** — client-initiated bidirectional streams (IDs `4 * N`); carry `DATA`, `HEADERS`, and (server to client) `PUSH_PROMISE`.
- **Push streams** — server-initiated unidirectional streams prefixed with stream type `0x01` followed by `push_id`; carry `HEADERS` and `DATA`.

Unknown frame types on request or control streams are preserved as `H3Frame.ReservedFrame` and ignored per RFC 9114 §7.2.8 (including GREASE types `0x1F * N + 0x21`).

## Quick start {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.frame.{
    H3Frame, UniStreamType,
    encode_frame, decode_frame, encode_stream_type, decode_stream_type,
    SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE,
};

fn main() {
    // Prefix a control stream with 0x00 followed by a SETTINGS frame.
    let mut wire: List<Byte> = List.new();
    encode_stream_type(&UniStreamType.ControlStream, &mut wire);

    let entries: List<(UInt64, UInt64)> = [
        (SETTING_QPACK_MAX_TABLE_CAPACITY, 4_u64),
        (SETTING_MAX_FIELD_SECTION_SIZE, 8_u64),
    ];
    let settings = H3Frame.SettingsFrame(entries);
    assert(settings.is_control_stream_legal());
    assert(!settings.is_request_stream_legal());
    encode_frame(&settings, &mut wire);

    // Decode the unidirectional stream prefix and then the SETTINGS frame.
    let (stream_kind, prefix_len) = decode_stream_type(wire.as_slice()).unwrap();
    assert(stream_kind is UniStreamType.ControlStream);

    let (decoded, end_pos) = decode_frame(wire.as_slice(), prefix_len).unwrap();
    assert_eq(end_pos, wire.len());
    assert(decoded.is_control_stream_legal());
    print(f"h3 control stream + settings ok: {wire.len()}B\n");
}
```

## Frame catalogue

| Type | Name | Control | Request | Semantics |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `DATA` | — | Yes | Body byte stream |
| `0x01` | `HEADERS` | — | Yes | QPACK-encoded field section |
| `0x03` | `CANCEL_PUSH` | Yes | — | Reject a server push (`push_id` varint) |
| `0x04` | `SETTINGS` | Yes | — | Parameter list of `(id, value)` varint pairs |
| `0x05` | `PUSH_PROMISE` | — | Yes | Server push announcement (`push_id` + headers) |
| `0x07` | `GOAWAY` | Yes | — | Graceful shutdown (`stream_id` or `push_id`) |
| `0x0D` | `MAX_PUSH_ID` | Yes | — | Raise server push ID ceiling |
| other | `ReservedFrame` | Yes | Yes | Ignored extension or GREASE frame (RFC 9114 §7.2.8) |

`core.net.h3.frame` provides `encode_frame(&H3Frame, &mut List<Byte>)` and `decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>` over `H3Frame` (`DataFrame`, `HeadersFrame`, `CancelPushFrame`, `SettingsFrame`, `PushPromiseFrame`, `GoawayFrame`, `MaxPushIdFrame`, `ReservedFrame`). Decode errors report `H3FrameError` (`Truncated`, `VarintFailure`, or `InvalidValue(Text)`).

## `SETTINGS` frame (`0x04`, §7.2.4)

```text
SETTINGS Frame {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

Registered identifiers in `core.net.h3.frame` (the first three are re-exported from `core.net.h3`):

| ID | Constant | Default | RFC |
| ---: | --- | ---: | --- |
| `0x01` | `SETTING_QPACK_MAX_TABLE_CAPACITY` | `0` | RFC 9204 §5 |
| `0x06` | `SETTING_MAX_FIELD_SECTION_SIZE` | Unspecified | RFC 9114 §7.2.4.1 |
| `0x07` | `SETTING_QPACK_BLOCKED_STREAMS` | `0` | RFC 9204 §5 |
| `0x08` | `SETTING_ENABLE_CONNECT_PROTOCOL` | `0` (off) | RFC 9220 |
| `0x33` | `SETTING_H3_DATAGRAM` | `0` (off) | RFC 9297 |

`H3Settings.defaults()` omits `0x06`. Call `with_field_section_limit(n)` to advertise a finite uncompressed header size limit (including `0`); values above `2⁶² − 1` return `H3Error.SettingOutOfRange`. `field_section_limit()` returns `Maybe.None` when omitted and `Maybe.Some(n)` when supplied. Unknown identifiers are preserved inside `H3Settings` (its `extras` field is private) and can be inspected via `H3Settings.to_entries(&self)`.

Example `SETTINGS` frame with `qpack_max_table_capacity = 4` and `max_field_section_size = 8`:

```text
[0x04]        // SETTINGS type
[0x04]        // length = 4 bytes
[0x01 0x04]   // qpack_max_table_capacity = 4
[0x06 0x08]   // max_field_section_size = 8
```

## Stream legality (§7.2)

| Frame | Control stream | Request stream | Push stream |
| --- | :---: | :---: | :---: |
| `DATA` | No | Yes | Yes |
| `HEADERS` | No | Yes | Yes |
| `CANCEL_PUSH` | Yes | No | No |
| `SETTINGS` | First frame only | No | No |
| `PUSH_PROMISE` | No | Yes (server to client) | No |
| `GOAWAY` | Yes | No | No |
| `MAX_PUSH_ID` | Yes | No | No |
| `ReservedFrame` | Yes | Yes | Yes |

`H3Frame` exposes `is_control_stream_legal(&self) -> Bool` and `is_request_stream_legal(&self) -> Bool`. Misplaced frames produce `H3Error.UnexpectedFrame { on_stream_kind, frame_type }`, and duplicate `SETTINGS` frames produce `H3Error.SettingsRepeat`; both map to wire code `H3ErrorCode.H3_FRAME_UNEXPECTED` (`0x0105`).

## Unidirectional stream prefixes (§6.2)

Each peer opens its control stream with varint prefix `0x00` followed immediately by `SETTINGS`:

```text
[0x00]                                // ControlStream
[0x04] [len] [settings entries...]    // SETTINGS frame
[subsequent control frames...]
```

`UniStreamType` (`encode_stream_type` / `decode_stream_type` in `core.net.h3.frame`) covers:

- `0x00` — Control stream (`STREAM_TYPE_CONTROL`)
- `0x01` — Push stream (`STREAM_TYPE_PUSH`, followed by `push_id` varint)
- `0x02` — QPACK encoder stream
- `0x03` — QPACK decoder stream

## `GOAWAY` (`0x07`)

Graceful-shutdown signal on the control stream carrying one varint:

- **Server to client**: the last client-initiated request `stream_id` the server will process.
- **Client to server**: the last `push_id` the client will accept.

Streams beyond that threshold are rejected with `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## See also

- [`core.net.h3` overview](/docs/stdlib/net/http3/) — module map and conformance status.
- [QPACK](/docs/stdlib/net/http3/qpack) — field section encoding inside `HEADERS` and `PUSH_PROMISE`.
- [Server push](/docs/stdlib/net/http3/server-push) — `PUSH_PROMISE`, `MAX_PUSH_ID`, and `CANCEL_PUSH`.
