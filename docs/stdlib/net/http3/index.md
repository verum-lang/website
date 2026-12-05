---
sidebar_position: 1
title: core.net.h3 — HTTP/3 + QPACK
description: Pure-Verum HTTP/3 (RFC 9114) + QPACK (RFC 9204) + extensible priorities (RFC 9218) — client and server facades over the core.net.quic transport.
---

# `core.net.h3` — HTTP/3 + QPACK

A pure-Verum implementation of HTTP/3, QPACK header compression, and
the extensible-priorities scheme:

| Spec | Title | Scope |
|------|-------|-------|
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | Frame layer, SETTINGS, streams, requests, responses |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | Static + dynamic tables, encoder and decoder state |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | `priority` header / `PRIORITY_UPDATE` frame |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | Huffman table | Reused by QPACK string encoding |

`core.net.h3` sits on top of [`core.net.quic`](/docs/stdlib/net/quic/). The QUIC
layer provides the streams; HTTP/3 frames flow inside them. Header
compression (QPACK) uses a pair of reserved unidirectional streams
per direction, exactly as the RFC prescribes.

## Module map

| Concern | Module | Key types |
|---------|--------|-----------|
| Frame layer (DATA / HEADERS / SETTINGS / CANCEL_PUSH / …) | `core.net.h3.frame` | `H3Frame`, `H3FrameError` |
| Settings | `core.net.h3.settings` | `H3Settings`, `H3SettingsId` |
| Requests / responses | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method` |
| Client facade | `core.net.h3.client` | `H3Client`, `ClientOptions`, `H3ClientError` |
| Server facade | `core.net.h3.server` | `H3Server`, `ServerOptions`, `H3Handler`, `H3ServerError` |
| Connection driver | `core.net.h3.connection` | `H3Connection`, `new_client`, `new_server`, `on_bidi_stream` |
| Priority (RFC 9218) | `core.net.h3.priority` | `Priority`, `Urgency`, `Incremental` |
| QPACK encoder | `core.net.h3.qpack.encoder` | `Encoder`, `EncoderInstruction` |
| QPACK decoder | `core.net.h3.qpack.decoder` | `Decoder`, `DecoderInstruction`, `HeaderField` |
| QPACK static table (99 entries) | `core.net.h3.qpack.static_table` | `STATIC_TABLE`, `lookup` |
| QPACK dynamic table | `core.net.h3.qpack.dynamic_table` | `DynamicTable`, capacity + eviction |
| Huffman (RFC 7541 App B) | `core.net.h3.qpack.huffman` | `encode`, `decode`, canonical table |
| Errors | `core.net.h3.error` | `H3Error`, `H3ErrorCode` |

## Request and response data

`H3Request.get(authority, path)` and `H3Request.post(authority, path, body)`
build requests. Call `with_header(name, value)` to append a field. A returned
`H3Response` exposes its status, ordered headers, body bytes and trailers.
Each `QpackHeaderField` has public `name` and `value` fields. Repeated names
retain their insertion order.

`H3Request.body_bytes()` borrows the payload. Consuming a request with
`into_parts()` yields its method, scheme, authority, request target, ordinary
fields and body, in that order. Weft splits the target at the first `?`.
The targets `/cogs` and `/cogs?` produce an absent query and an empty query,
respectively. The HTTP/3 authority supplies the `host` value. Other repeated
header fields keep their order. The extension method `TRACE` maps to
`Method.Trace`, and an unsupported method returns `WeftError.MethodNotAllowed`.

To supply repeated fields in a response, append each value to a `Headers`
and pass it to `Response.with_headers(headers)`. The Weft conversion preserves
the status, ordered fields and body. On macOS the native compiler currently
declines a conversion that reads a packed array across control flow. The
interpreter executes the same conversion.

```verum
mount core.net.h3.request.H3Response;
mount core.net.h3.qpack.QpackHeaderField;

fn example_response() -> H3Response {
    let mut response = H3Response.status(404_u16)
        .with_header("vary", "accept-encoding")
        .with_header("vary", "origin");
    let body: List<Byte> = [0_u8, 255_u8];
    response.body = body;
    response.trailers.push(QpackHeaderField { name: "server", value: "" });
    response
}
```

`H3Connection.send_response(stream_id, &response)` queues a HEADERS frame
with `:status` first, a DATA frame for a nonempty body, and a second HEADERS
frame for nonempty trailers. The queued write carries FIN. To retrieve the
encoded stream bytes, call `drain_outbound()`.

Call `into_parts()` on each outbound `StreamWrite` to take its stream ID,
bytes and FIN flag. A peer can receive the frame one byte at a time.
`take_request()` and `take_response(stream_id)` deliver completed messages
once, after FIN. Informational responses leave the stream open for the final
response. A response's trailing fields stay separate from its initial
headers. DATA before the initial headers and FIN within a partial frame
are errors. These send and receive paths execute in the interpreter.
On macOS native compilation currently stops on the Huffman decoder's
fixed-size working array.

## Connection settings and transport

`H3Settings.defaults()` leaves the field-section size limit unspecified.
Use `with_field_section_limit(maximum)` to advertise a finite limit,
including zero. Pass the resulting settings to `ClientOptions.with_settings`
or `ServerOptions.with_settings`. The connection writes them in its first
control-stream frame. See [HTTP/3 frames](/docs/stdlib/net/http3/frames).

The HTTP/3 connection driver accepts QUIC stream bytes and queues outbound
writes. The high-level client resolves a peer and builds the HTTP/3 state.
Its transport read returns an empty batch and its write discards the batch,
so a request through this facade cannot yet receive a network response.
`H3Server.bind` opens a UDP endpoint and returns a bind error for an invalid
address or an occupied port. Pass port zero to request an available port,
read the bound address with `local_addr()`, and release it with `close().await`.
Each completed request gets one handler invocation. The server reads the body from the authenticated QUIC stream and sends the response headers and body on that same stream. The listener releases its socket when its owning task is cancelled.

Both client constructors require an HTTPS URL with a host. They use port 443 when the authority omits a port and preserve explicit ports in the HTTP authority. A bracketed IPv6 literal is parsed locally. User information and the request path are excluded from the authority. The resumed constructor rejects early data larger than the ticket’s allowance before resolving the peer.

The high-level client exposes `get(path)`, `post(path, content_type, body)`
and `send(&request)`. The server accepts a closure with `run(handler)` or
an implementation of `H3Handler.serve(&self, req)` with `run_with(handler)`.

## QPACK

QPACK is HPACK-for-HTTP/3 — header compression with the wrinkle that
encoder state updates flow on a unidirectional stream so that the
receiver can process header blocks out of order.

- **Static table** — 99 entries per RFC 9204 Appendix A. Constant
  lookups; always safe to reference by index.
- **Dynamic table** — its capacity is bounded by the peer’s
  `QPACK_MAX_TABLE_CAPACITY` setting. The decoder
  maintains "known-received" indices via the
  QPACK_DECODER stream; the encoder blocks on insertions whose
  acknowledgement hasn't been observed.
- **Huffman** — RFC 7541 Appendix B table, reused verbatim. String
  literals are encoded Huffman-compressed when that strictly
  decreases byte count.

### One session, both directions

There is no `Encoder` type and no `Decoder` type. QPACK is a single
`QpackSession` carrying both dynamic tables — yours and the peer's —
which is why its constructor takes two capacities:

```verum
mount core.net.h3.qpack.session.{QpackSession};
mount core.net.h3.qpack.{QpackHeaderField};

fn roundtrip(
    headers: &List<QpackHeaderField>,
) -> Result<List<QpackHeaderField>, QpackDecodeError> {
    let mut qp = QpackSession.new(0, 0);      // own cap, peer cap
    let wire = qp.encode_field_section(headers)?;
    qp.decode_field_section(wire.as_slice())
}
```

The instruction streams are the session's too — `drain_encoder_out`,
`drain_decoder_out`, `on_peer_encoder_bytes`, `on_peer_decoder_bytes` —
and capacity is changed with `set_encoder_capacity`, not
`set_max_capacity`.

With dynamic table capacity 0 (the v0.1 default), the encoder runs in
"static + literal" mode — no inter-stream coordination needed. This
matches what every major HTTP/3 client negotiates today. Dynamic-table
mode lands in a v1.1 followup and requires wiring the encoder's
blocking/unblocking queue into the QUIC stream scheduler.

### Known-answer test coverage

| Test | File |
|------|------|
| Static table — 99 entries + out-of-range rejection | `vcs/specs/L2-standard/net/h3/qpack_static_table_coverage.vr` |
| Huffman round-trip (RFC 7541 §C.4 + 256-byte stress) | `vcs/specs/L2-standard/net/h3/qpack_huffman_roundtrip.vr` |
| Encoder/decoder round-trip (4 representation variants) | `vcs/specs/L2-standard/net/h3/qpack_encoder_decoder_roundtrip.vr` |

## Priorities

`core.net.h3.priority` parses the `priority` header (RFC 9218
§4) and the `PRIORITY_UPDATE` frame (§6). Priorities carry two
parameters:

- `u` — **urgency**, integer 0–7 (0 is highest), default 3.
- `i` — **incremental**, boolean, default `false`. When `true`, the
  server can interleave DATA chunks from multiple concurrent
  requests at the same urgency.

```verum
// The type is `H3Priority`, and `urgency` / `incremental` are FIELDS,
// not accessor methods. There is no `Urgency` type — urgency is a
// `UInt8` in 0..7 (0 = highest, default 3) per RFC 9218 §4.1.
mount core.net.h3.priority.{H3Priority, parse_header};

// `parse_header` is a FREE function and takes the raw header VALUE as
// bytes, not a Text — there is no `H3Priority.parse`.
let p = parse_header(&"u=1, i".as_bytes())
    .unwrap_or(H3Priority.default());
let _ = (p.urgency, p.incremental);        // UInt8, Bool
```

Priorities are hints — the server-side scheduler uses them to order
outbound DATA frames but is not obligated to obey (per §5).

## Refinement contracts

H3 invariants (the bulk of H3 is byte-level shuffling, but the QPACK
dynamic table carries one):

| Invariant | Module |
|-----------|--------|
| Dynamic table size ≤ negotiated capacity | `qpack.dynamic_table` |
| HEADERS frame Huffman tree well-formed (RFC 7541 Appendix B) | `qpack.huffman` |
| Control stream id < 4 (reserved) | `connection` |

## Deep-dive pages

- [Frames (RFC 9114 §7)](/docs/stdlib/net/http3/frames) — all 7 frame types byte-exact,
  control-vs-request legality, SETTINGS identifiers.
- [QPACK (RFC 9204)](/docs/stdlib/net/http3/qpack) — static + dynamic table, prefixed-integer
  codec, Huffman, encoder / decoder stream instructions, field sections.
- [Priority (RFC 9218)](/docs/stdlib/net/http3/priority) — H3Priority, PRIORITY_UPDATE
  frames, Structured-Header parsing.
- [Server push (§4.6 + §7.2.5)](/docs/stdlib/net/http3/server-push) — PushEmitter,
  push_id lifecycle, MAX_PUSH_ID / CANCEL_PUSH.

## Status

Client + server facades ship. QPACK baseline (`max_table_capacity=0`)
is production-ready; dynamic-table encoder extensions are scaffolded
for v1.1. The L2 conformance suite: **24/24** byte-exact + surface
tests covering every frame type, full QPACK instruction + field
section encoding, priority parsing, and the push emitter lifecycle.
The RFC 9204 Huffman codec passes byte-for-byte against the
canonical HPACK table ([`rfc9204_qpack_huffman`](#see-also)).

## See also

- [`core.net.quic`](/docs/stdlib/net/quic/) — the transport HTTP/3 sits on.
- [`core.net.tls13`](/docs/stdlib/net/tls/) — TLS 1.3 handshake consumed by QUIC.
- [`core.net.weft`](/docs/stdlib/net/weft/overview) — middleware (circuit
  breakers, retries, rate limiters) sits above H3 on the server side.
