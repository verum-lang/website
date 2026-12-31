---
sidebar_position: 37
title: core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK
description: Pure-Verum HTTP/2 wire protocol (frame layer, SETTINGS, stream FSM) and HPACK header compression (static/dynamic tables, Huffman, literal forms). The substrate for any HTTP/2 client, server, or proxy.
status: partial
status_detail: "Interpreter conformance tests pass across all 8 submodules in core-tests/net/http2: error, hpack, static_table, and stream are stable, while the umbrella, frame, settings, and huffman suites carry partial coverage; native AOT parity is tracked separately."
---

# `core.net.http2` — HTTP/2 + HPACK

Pure-Verum implementation of HTTP/2 (RFC 7540 / RFC 9113) and its sibling header compression format HPACK (RFC 7541), placed at **Ring 5 — domain** in `core/rings.toml`. `core.net.http2` supplies the wire-level primitives — frame encode/decode, HPACK encoder/decoder, SETTINGS validation, and the per-stream finite state machine — from which an HTTP/2 client, server, or transparent proxy is assembled.

## Choosing an HTTP/2 component {#choosing-an-http2-component}

| Need | Use | Module |
| --- | --- | --- |
| Parse or serialize 9-byte headers and typed frames (`DATA`, `HEADERS`, `SETTINGS`, `PING`, `GOAWAY`, `WINDOW_UPDATE`, `RST_STREAM`, `CONTINUATION`) | `FrameHeader`, `Http2Frame`, `FrameType`, `FrameFlags` | `core.net.http2.frame` |
| Negotiate connection limits and validate RFC §6.5.2 bounds | `Settings`, `SettingId`, `apply` | `core.net.http2.settings` |
| Compress and decompress header blocks with static/dynamic tables | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable` | `core.net.http2.hpack` |
| Track RFC §5.1 stream lifecycle transitions and allocate stream IDs | `StreamFsm`, `StreamState`, `StreamEvent` | `core.net.http2.stream` |
| Shared Huffman codec or 61-entry static header table (also reused by QPACK) | `huffman`, `static_table` | `core.net.http2.huffman` / `core.net.http2.static_table` |
| Higher-level networking, QUIC/HTTP/3 transport, or service-mesh control planes | [`core.net`](./net), [`core.net.quic` / HTTP/3](./quic-http3), or [`core.mesh`](./mesh) | Sibling networking / mesh modules |

## Spec alignment

| Spec | Title | Coverage |
| --- | --- | --- |
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | Frame layer, SETTINGS, stream FSM, GOAWAY, error codes |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | Static table (§A), dynamic table, Huffman (§B), integer codec (§5.1), literal forms (§6.1–§6.3) |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2 (obsoletes 7540) | Clarifications carried forward; deprecated stream priority tree is not implemented |

## Module layout

| Submodule | Purpose |
| --- | --- |
| `core.net.http2` (`mod`) | `PREFACE` (24-byte magic) and re-exports of the core framing, SETTINGS, HPACK encoder/decoder, stream FSM, and error types (mount submodules directly for `StreamEvent`, `PriorityData`, settings constants, `Http2DynamicTable`, `huffman`, and `static_table`) |
| `core.net.http2.error` | `Http2Error` scope-tagged variant, `ErrorCode` with all 14 RFC §7 constants, `connection_error`, `stream_error` |
| `core.net.http2.frame` | `FrameHeader`, `Http2Frame` typed ADT, `FrameType`, `FrameFlags`, `PriorityData`, `encode` / `decode_payload` |
| `core.net.http2.settings` | `Settings`, `SettingId`, RFC §6.5.2 defaults, bounds-checking `apply` |
| `core.net.http2.huffman` | RFC 7541 Appendix B Huffman encoding and bounded decoding shared by HPACK and QPACK |
| `core.net.http2.static_table` | 61-entry HPACK static table (RFC 7541 §A) |
| `core.net.http2.hpack` | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable`, `HpackError` |
| `core.net.http2.stream` | `StreamFsm`, `StreamState`, `StreamEvent`, `StreamTransitionError`, stream-ID allocators |

## Quick start {#quick-start}

Encode and decode an HTTP/2 HPACK header block and advance a client stream state machine from `Idle` to `Closed`:

```verum
mount core.net.http2.hpack.{HeaderField, HpackEncoder, HpackDecoder};
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

fn main() {
    let mut enc = HpackEncoder.new();
    let mut headers: List<HeaderField> = List.new();
    headers.push(HeaderField.new(":method", "GET"));
    let mut block: List<Byte> = List.new();
    enc.encode(&headers, &mut block);

    let mut dec = HpackDecoder.new();
    let decoded = dec.decode(block.as_slice()).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].name(), ":method");
    assert_eq(*decoded[0].value(), "GET");

    let mut fsm = StreamFsm.new(1);
    fsm.step(&StreamEvent.SendHeaders { end_stream: true }).unwrap();
    fsm.step(&StreamEvent.RecvHeaders { end_stream: true }).unwrap();
    assert_eq(fsm.state(), StreamState.Closed);
}
```

## Connection preface

Every HTTP/2 connection opens with the client transmitting exactly these 24 bytes (RFC 9113 §3.4) immediately after ALPN-negotiated TLS (`h2`) completes:

```verum
mount core.net.http2.{PREFACE, Http2Error};
mount core.net.tcp.TcpStream;

// PREFACE: [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
// On TcpStream use write_all_bytes(&PREFACE).await (TlsStream exposes async write_all).
// Helper read_exact_24 reads 24 bytes from the transport and maps I/O errors to Http2Error.IoFailure.
async fn exchange_preface(stream: &mut TcpStream) -> Result<(), Http2Error> {
    stream.write_all_bytes(&PREFACE[..]).await
        .map_err(|e| Http2Error.IoFailure(f"{e}"))?;
    let got: [Byte; 24] = read_exact_24(stream).await?;
    if got != PREFACE {
        return Result.Err(Http2Error.BadClientPreface);
    }
    Result.Ok(())
}
```

After the preface each peer sends a `SETTINGS` frame; `SETTINGS` frames are mandatory and appear before any other frame type.

## Frame pipeline

```mermaid
flowchart LR
    R[Read 9-byte header] --> D[FrameHeader.decode]
    D --> B{"length <= MAX_FRAME_SIZE?"}
    B -->|no| G[GOAWAY + FRAME_SIZE_ERROR]
    B -->|yes| P[Read payload]
    P --> F[Http2Frame.decode_payload]
    F --> M[Dispatch by variant]
```

A minimal frame loop (where `read_exact_9`, `read_exact_owned`, and `send_settings_ack` are transport helpers mapping I/O errors to `Http2Error.IoFailure`):

```verum
mount core.net.tcp.{TcpStream};
mount core.net.http2.{
    FrameHeader, Http2Frame, Settings, Http2Error, ErrorCode, connection_error,
};

async fn run_frame_loop(
    mut stream: TcpStream,
    mut settings: Settings,
) -> Result<(), Http2Error> {
    loop {
        let hdr_buf: [Byte; 9] = read_exact_9(&mut stream).await?;
        let header = FrameHeader.decode(&hdr_buf[..])?;

        if (header.length as UInt32) > settings.max_frame_size {
            return Result.Err(connection_error(
                ErrorCode.FRAME_SIZE_ERROR,
                &"over-limit",
            ));
        }
        let payload = read_exact_owned(&mut stream, header.length).await?;
        let frame = Http2Frame.decode_payload(&header, payload.as_slice())?;

        match frame {
            Http2Frame.SettingsFrame { ack, params } => {
                if !ack {
                    let mut i: Int = 0;
                    while i < params.len() {
                        let (id, value) = params[i];
                        settings.apply(id, value)?;
                        i = i + 1;
                    }
                    send_settings_ack(&mut stream).await?;
                }
            },
            Http2Frame.HeadersFrame { stream_id, block_fragment, end_stream, .. } => {
                // HPACK decode + StreamFsm step + application dispatch.
            },
            Http2Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // Flow-control accounting + body assembly.
            },
            Http2Frame.GoAwayFrame { .. } => {
                return Result.Ok(());
            },
            _ => {
                // PING, WINDOW_UPDATE, RST_STREAM, PRIORITY, CONTINUATION, UnknownFrame
            },
        }
    }
}
```

## Frame types (`Http2Frame`, RFC 9113 §6)

| `Http2Frame` variant | `FrameType` wire byte | Purpose | Valid stream ID |
| --- | --- | --- | --- |
| `DataFrame` | `0x0` | Application payload; flow-controlled | stream ≠ 0 |
| `HeadersFrame` | `0x1` | Request / response header block fragment | stream ≠ 0 |
| `PriorityFrame` | `0x2` | Advisory priority (deprecated in RFC 9113) | stream ≠ 0 |
| `RstStreamFrame` | `0x3` | Terminate a single stream | stream ≠ 0 |
| `SettingsFrame` | `0x4` | Connection parameters or ACK | stream = 0 |
| `PushPromiseFrame` | `0x5` | Server-push reservation | stream ≠ 0 |
| `PingFrame` | `0x6` | Keepalive / RTT probe (8 opaque bytes) | stream = 0 |
| `GoAwayFrame` | `0x7` | Graceful connection shutdown | stream = 0 |
| `WindowUpdateFrame` | `0x8` | Flow-control credit increment | 0 or stream ID |
| `ContinuationFrame` | `0x9` | `HEADERS` / `PUSH_PROMISE` continuation fragment | stream ≠ 0 |
| `UnknownFrame` | `> 0x9` | Unrecognized extension frame preserved raw | any valid 31-bit ID |

A frame arriving on the wrong stream ID surfaces as `Http2Error.ConnectionError` with `ErrorCode.PROTOCOL_ERROR` — per RFC 9113 §5.1, `stream 0` is reserved for connection-scoped frames and cannot carry request or response data. `Http2Frame.encode(&self, out: &mut List<Byte>) -> Result<(), Http2Error>` validates stream IDs, payload bounds, and priority dependencies before appending any bytes to `out`.

## `SettingId` and `Settings`

```verum
public type SettingId is {
    value: UInt16,
};

implement SettingId {
    public const HEADER_TABLE_SIZE: UInt16      = 0x1;
    public const ENABLE_PUSH: UInt16            = 0x2;
    public const MAX_CONCURRENT_STREAMS: UInt16 = 0x3;
    public const INITIAL_WINDOW_SIZE: UInt16    = 0x4;
    public const MAX_FRAME_SIZE: UInt16         = 0x5;
    public const MAX_HEADER_LIST_SIZE: UInt16   = 0x6;
}
```

### Default values and bounds

| Parameter | RFC default | Bounds enforced by `Settings.apply` |
| --- | --- | --- |
| `HEADER_TABLE_SIZE` | `4096` | Unsigned 32-bit, no hard upper bound |
| `ENABLE_PUSH` | `1` (`true`) | `0` or `1` — any other value returns `PROTOCOL_ERROR` |
| `MAX_CONCURRENT_STREAMS` | `0xFFFFFFFF` (unbounded) | `0` disables new streams (legal) |
| `INITIAL_WINDOW_SIZE` | `65535` | `<= 2³¹ − 1` (`0x7FFFFFFF`); overflow returns `FLOW_CONTROL_ERROR` |
| `MAX_FRAME_SIZE` | `16384` | `16384` (`2¹⁴`) to `16777215` (`2²⁴ − 1`); out of range returns `PROTOCOL_ERROR` |
| `MAX_HEADER_LIST_SIZE` | `0xFFFFFFFF` (unbounded) | Advisory — peers may still send larger lists |

`Settings.apply(id, value)` performs these bounds checks and returns `Http2Error.ConnectionError` on violation so a misbehaving peer cannot silently poison connection state. Unknown `SettingId` values are ignored per RFC 9113 §6.5.2.

## HPACK (`core.net.http2.hpack`)

HPACK encodes a sequence of header fields as wire representations:

| Form | Prefix | RFC 7541 section | Use |
| --- | --- | --- | --- |
| Indexed header field | `0b1xxxxxxx` | §6.1 | Reference a static or dynamic table entry |
| Literal with incremental indexing | `0b01xxxxxx` | §6.2.1 | Emit and insert into the dynamic table |
| Literal without indexing | `0b0000xxxx` | §6.2.2 | Emit without inserting |
| Literal never-indexed | `0b0001xxxx` | §6.2.3 | Emit; proxies must preserve never-indexed encoding (for secrets) |
| Dynamic table size update | `0b001xxxxx` | §6.3 | Shrink or grow the decoder's dynamic table |

### Encoder / decoder pair

Keep one `HpackEncoder` and one `HpackDecoder` per direction of a connection. In the example below, the first header enters the dynamic table while the second uses the never-indexed representation:

```verum
mount core.net.http2.hpack.{HeaderField, HpackEncoder, HpackDecoder, HpackError};

fn encode_and_read() -> Result<List<HeaderField>, HpackError> {
    let mut enc = HpackEncoder.new();
    let mut headers: List<HeaderField> = List.new();
    headers.push(HeaderField.new("x-key", "second"));

    let mut block: List<Byte> = List.new();
    enc.encode(&headers, &mut block);
    enc.encode_never_indexed(&HeaderField.new("x-another", "third"), &mut block);

    let mut dec = HpackDecoder.new();
    dec.decode(block.as_slice())
}
```

The decoder returns fields in wire order. Each field's `name()` and `value()` borrow its text. Invalid indices produce `HpackError.InvalidIndex`.

### Dynamic table sizing

The dynamic table starts at `core.net.http2.settings.DEFAULT_HEADER_TABLE_SIZE = 4096` bytes. Calling `decoder.set_max_table_size(size)` updates the allowed cap and immediately shrinks the table when `size` is smaller than the current table limit; growing the active table size happens when the peer emits a §6.3 dynamic table size update instruction in a header block. The encoder schedules a resize via `schedule_resize(new_max)`, emitting a §6.3 size update ahead of the next encoded header block.

Each entry costs `name.len() + value.len() + 32` bytes. Inserting an entry larger than the current maximum size clears the dynamic table while still emitting the decoded header field.

### Huffman codec (`core.net.http2.huffman`)

`core.net.http2.huffman` exposes RFC 7541 §5.2 / Appendix B Huffman string encoding and bounded decoding (shared with `core.net.h3` QPACK):

| Function / Type | Signature / Variants | Semantics |
| --- | --- | --- |
| `encode` | `fn(input: &[Byte], out: &mut List<Byte>)` | Appends one EOS-padded Huffman-encoded string to `out` |
| `encoded_length` | `fn(input: &[Byte]) -> Int` | Exact encoded byte length including trailing EOS-prefix padding |
| `decode` | `fn(input: &[Byte], max_output: Int, out: &mut List<Byte>) -> Result<Int, DecodeError>` | Appends up to `max_output` decoded octets and returns bytes appended; leaves `out` unchanged on error |
| `DecodeError` | `Invalid` \| `OutputTooLarge { limit: Int }` | Rejects non-EOS or `> 7`-bit padding, explicit EOS symbols, and outputs exceeding `max_output` (`Display`, `Debug`, `PartialEq`, `Eq`) |

## Static table (`core.net.http2.static_table`)

`core.net.http2.static_table.entry(index)` returns `Maybe<HpackStaticEntry>`. Indices `1` through `61` select RFC 7541 Appendix A entries from `:authority` through `www-authenticate`; any other index yields `Maybe.None`. Both `name()` and `value()` borrow static text. In a combined lookup with `Http2DynamicTable.lookup`, index `62` selects the newest dynamic entry.

## Stream state machine (`core.net.http2.stream`)

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> ReservedLocal: send PUSH_PROMISE
    Idle --> ReservedRemote: recv PUSH_PROMISE
    Idle --> Open: send/recv HEADERS (no END_STREAM)
    Idle --> HalfClosedLocal: send HEADERS + END_STREAM
    Idle --> HalfClosedRemote: recv HEADERS + END_STREAM
    ReservedLocal --> HalfClosedRemote: send HEADERS
    ReservedRemote --> HalfClosedLocal: recv HEADERS
    Open --> HalfClosedLocal: send END_STREAM
    Open --> HalfClosedRemote: recv END_STREAM
    HalfClosedLocal --> Closed: recv END_STREAM or RST_STREAM
    HalfClosedRemote --> Closed: send END_STREAM or RST_STREAM
    Open --> Closed: RST_STREAM
    ReservedLocal --> Closed: RST_STREAM
    ReservedRemote --> Closed: RST_STREAM
    Closed --> [*]
```

```verum
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState, StreamTransitionError};

fn drive_client_stream() -> Result<(), StreamTransitionError> {
    let mut fsm = StreamFsm.new(3);  // client streams are odd
    let send_hdrs = StreamEvent.SendHeaders { end_stream: false };
    let send_data = StreamEvent.SendData { end_stream: true };
    let recv_hdrs = StreamEvent.RecvHeaders { end_stream: true };

    fsm.step(&send_hdrs)?;  // Idle -> Open
    fsm.step(&send_data)?;  // Open -> HalfClosedLocal
    fsm.step(&recv_hdrs)?;  // HalfClosedLocal -> Closed
    assert_eq(fsm.state(), StreamState.Closed);
    Result.Ok(())
}
```

Invalid transitions surface as `StreamTransitionError.InvalidTransition { state, event }`; the connection driver translates these to either a stream-level `RST_STREAM` with `PROTOCOL_ERROR` or a connection-level `GOAWAY` depending on severity (RFC 9113 §5.4).

### Stream-ID allocation

| Role | Parity | Helper |
| --- | --- | --- |
| Client-initiated | Odd | `next_client_stream_id(current) -> Maybe<UInt32>` |
| Server push | Even | `next_server_stream_id(current) -> Maybe<UInt32>` |

Both return `Maybe.None` once the 31-bit ID space (`0x7FFFFFFF`) is exhausted — the driver MUST then send `GOAWAY` and close the connection (RFC 9113 §5.1.1).

## Error model (`core.net.http2.error`)

```verum
public type Http2Error is
    | ConnectionError { public code: ErrorCode, public reason: Text }
    | StreamError { public stream_id: UInt32, public code: ErrorCode, public reason: Text }
    | NeedMore
    | BadClientPreface
    | MalformedFrame(Text)
    | HpackError(Text)
    | FrameSizeExceeded { public size: Int, public limit: Int }
    | IoFailure(Text)
    | ExcessiveRstStream;
```

### `ErrorCode` constants (RFC 9113 §7)

| Hex | Constant | Meaning |
| --- | --- | --- |
| `0x00` | `NO_ERROR` | Clean shutdown |
| `0x01` | `PROTOCOL_ERROR` | Generic protocol violation |
| `0x02` | `INTERNAL_ERROR` | Peer internal error |
| `0x03` | `FLOW_CONTROL_ERROR` | Window accounting inconsistent |
| `0x04` | `SETTINGS_TIMEOUT` | `SETTINGS` ACK took too long |
| `0x05` | `STREAM_CLOSED` | Frame received on a closed stream |
| `0x06` | `FRAME_SIZE_ERROR` | Frame exceeded `MAX_FRAME_SIZE` |
| `0x07` | `REFUSED_STREAM` | Server refused to process stream — safe to retry |
| `0x08` | `CANCEL` | Request is no longer needed |
| `0x09` | `COMPRESSION_ERROR` | HPACK state corrupted — connection-fatal |
| `0x0A` | `CONNECT_ERROR` | `CONNECT` tunnel failed |
| `0x0B` | `ENHANCE_YOUR_CALM` | Admission control — back off (also paired with `ExcessiveRstStream`) |
| `0x0C` | `INADEQUATE_SECURITY` | TLS parameters too weak |
| `0x0D` | `HTTP_1_1_REQUIRED` | Peer cannot speak HTTP/2 on this request |

`connection_error(code, reason)` and `stream_error(stream_id, code, reason)` construct `ConnectionError` and `StreamError` values by wrapping the raw `UInt32` code in `ErrorCode.new` and cloning `reason`.

## Flow control

`DEFAULT_INITIAL_WINDOW_SIZE` (`65535`) bounds how much `DATA` each peer may transmit before receiving a `WINDOW_UPDATE`. Each `DATA` frame decrements both the stream-level and connection-level windows; a negative window is a `FLOW_CONTROL_ERROR`. The wire layer tracks and validates the frame primitives; BDP-driven window auto-tuning and per-stream scheduling belong to the connection driver layer (such as `core.net.weft.http2`).

## Known limitations

- The RFC 7540 §5.3 priority dependency tree is not implemented (deprecated in RFC 9113 in favour of extensible priorities).
- Automatic BDP window auto-tuning and full connection multiplexing live above this wire-layer module.
- ALPN negotiation (`h2`) is handled by `core.net.tls` and passed into the HTTP/2 driver.

## Status

| Submodule | Status | Conformance suite |
| --- | --- | --- |
| `core.net.http2` (umbrella) | **partial** | [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| `core.net.http2.error` | **stable** | [core-tests/net/http2/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/error) |
| `core.net.http2.hpack` | **stable** | [core-tests/net/http2/hpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/hpack) |
| `core.net.http2.static_table` | **stable** | [core-tests/net/http2/static_table](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/static_table) |
| `core.net.http2.stream` | **stable** | [core-tests/net/http2/stream](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/stream) |
| `core.net.http2.frame` | **partial** | [core-tests/net/http2/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/frame) |
| `core.net.http2.settings` | **partial** | [core-tests/net/http2/settings](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/settings) |
| `core.net.http2.huffman` | **partial** | [core-tests/net/http2/huffman](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/huffman) |

## See also

- [`core.net.http3` / `core.net.h3`](/docs/stdlib/net/http3/) — HTTP/3 + QPACK sharing the Huffman table and static-table model.
- [`core.net.tls13`](/docs/stdlib/net/tls/) — TLS 1.3 handshake that negotiates the `h2` ALPN identifier.
- [`core.net.weft`](/docs/stdlib/net/weft/overview) — HTTP server framework integrating HTTP/2 connections.
- [`core.compress`](/docs/stdlib/compress) — payload compression sits above HTTP/2 framing, not inside HPACK.
