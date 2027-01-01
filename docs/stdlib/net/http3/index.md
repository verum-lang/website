---
sidebar_position: 1
title: core.net.h3 & core.net.http3 — HTTP/3 + QPACK
description: Pure-Verum HTTP/3 (RFC 9114), QPACK (RFC 9204), extensible priorities (RFC 9218), server push, streaming, and WebTransport over QUIC.
status: partial
status_detail: "Interpreter conformance tests pass across all HTTP/3 and QPACK suites: core.net.h3.error and core.net.http3.qpack are stable, and the umbrella net/h3 and net/http3 suites plus h3/{frame, settings, request, connection, client, server, streaming, webtransport, priority, push, qpack.*} and http3/{client, error, frame, server} carry partial coverage; native AOT parity is tracked separately."
---

# `core.net.h3` & `core.net.http3` — HTTP/3 + QPACK

Verum's pure-Verum HTTP/3 stack (**Ring 5 — domain** in `core/rings.toml`) implements HTTP/3, QPACK header compression, extensible priorities, server push, streaming response writers, and WebTransport over [`core.net.quic`](/docs/stdlib/net/quic/).

## Choosing an HTTP/3 layer {#choosing-an-http3-layer}

| Need | Namespace | Primary types & entry points |
| --- | --- | --- |
| Live HTTP/3 client or server over QUIC/UDP sockets | `core.net.http3` | `Http3Client`, `Http3Server`, `Http3Request`, `Http3Response`, `ALPN` |
| Sans-I/O RFC 9114 state machine, custom transports, or deterministic tests | `core.net.h3` | `H3Connection`, `H3Frame`, `H3Settings`, `H3Request`, `H3Response`, `H3Server` |
| Stateless or dynamic QPACK header compression (RFC 9204) | `core.net.h3.qpack` / `core.net.http3.qpack` | `QpackSession`, `encode_field_section`, `decode_field_section`, `QpackEncoder`, `QpackDecoder` |
| Extensible HTTP priorities (RFC 9218) and Weft scheduling | `core.net.h3.priority` / `core.net.weft.h3_priority` | `H3Priority`, `PriorityUpdate`, `parse_header`, `PrioritySlot` |
| Server push, backpressured streaming bodies, or WebTransport | `core.net.h3.{push, streaming, webtransport}` | `PushEmitter`, `H3StreamingResponse`, `WtSession`, `WebTransportHandler` |

## Quick start {#quick-start}

Construct an `H3Response` with repeated headers, trailers, and an explicit `H3Settings` field-section limit without opening a UDP socket:

```verum
mount core.net.h3.request.{H3Response};
mount core.net.h3.qpack.{QpackHeaderField};
mount core.net.h3.settings.{H3Settings};

fn example_response() -> H3Response {
    let mut response = H3Response.status(404_u16)
        .with_header("vary", "accept-encoding")
        .with_header("vary", "origin");
    let body: List<Byte> = [0_u8, 255_u8];
    response.body = body;
    response.trailers.push(QpackHeaderField { name: "server", value: "" });
    response
}

fn main() {
    let response = example_response();
    let settings = H3Settings.defaults().with_field_section_limit(16_384_u64).unwrap();
    assert_eq(response.status, 404_u16);
    assert_eq(response.trailers.len(), 1);
    assert_eq(settings.field_section_limit(), Maybe.Some(16_384_u64));
    print(f"h3 ok: status={response.status}, body={response.body.len()}B\n");
}
```

## Specification alignment

| Spec | Title | Scope |
| --- | --- | --- |
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | Frame codec, `SETTINGS`, unidirectional control/push streams, requests, responses, server push |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | 99-entry static table, dynamic table, prefixed integers, encoder/decoder streams, field sections |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | `priority` header, `PRIORITY_UPDATE` frames, `H3Priority` ordering |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | Huffman table | Shared canonical Huffman codec for HPACK and QPACK |

## `core.net.h3` vs `core.net.http3`

The HTTP/3 stack is split into two cooperating namespaces sharing a single wire-constant and error-code source of truth:

- **`core.net.h3`** is the **sans-I/O protocol engine**: RFC 9114 wire frames (`H3Frame`), `H3Settings`, `H3Connection` state machine, `H3Request`/`H3Response`, full QPACK codecs (`static_table`, `dynamic_table`, `integer`, `huffman`, `instructions`, `encoder`, `decoder`, `session`), RFC 9218 priorities (`H3Priority`), server push (`PushEmitter`), backpressured streaming (`H3DataSink`/`H3StreamingResponse`), WebTransport session primitives (`WtSession`), and typed protocol facades (`H3Client`/`H3Server`).
- **`core.net.http3`** is the **live QUIC runtime layer** built directly on top of `core.net.h3` and `core.net.quic.{QuicConnection, QuicListener, QuicStream}`: its umbrella re-exports `Http3Client`, `Http3Server`, `ALPN = "h3"`, `Http3Error`, `Http3ErrorCode`, `H3FrameType`, `Http3Frame`, and `QpackEncoder`/`QpackDecoder` adapters accepting HTTP/2 `HeaderField` values (while `Http3Response` lives in `core.net.http3.client` and `Http3Request`/`Http3RequestHandle` live in `core.net.http3.server`). Its error-code type is directly unified as `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;`, and `core.net.http3.frame` sources its RFC 9114 frame-type (`FT_*`) and `SETTINGS` (`SETTING_*`) constants directly from `core.net.h3.frame`.

Use `core.net.http3.{Http3Client, Http3Server}` when opening real QUIC network connections. Use `core.net.h3.*` directly when driving a custom transport, testing deterministically, or embedding HTTP/3 and QPACK codecs inside proxies and frameworks such as `core.net.weft.h3` (`WeftH3Config`, `WeftH3Server<H>`, `WeftH3RequestHandler<H>`) and `core.net.weft.http3` (`WeftQuicConfig`, `Http3WeftServer<H>`).

## Module map

| Concern | Module | Key types & functions |
| --- | --- | --- |
| Frame codec | `core.net.h3.frame` | `H3Frame`, `H3FrameError`, `UniStreamType`, `encode_frame`, `decode_frame` |
| Settings | `core.net.h3.settings` | `H3Settings`, `defaults`, `with_field_section_limit`, `from_entries`, `to_entries` |
| Requests / responses | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method`, `parse_request_from_fields`, `parse_response_from_fields` |
| Connection state machine | `core.net.h3.connection` | `H3Connection`, `H3Role`, `H3Phase`, `StreamWrite`, `new_client`, `new_server`, `on_bidi_stream`, `on_uni_stream` |
| Priority (RFC 9218) | `core.net.h3.priority` | `H3Priority`, `PriorityUpdate`, `PriorityUpdateTarget`, `PriorityParseError`, `parse_header`, `encode_header` |
| Server push (RFC 9114 §4.6) | `core.net.h3.push` | `PushEmitter`, `PushReservation`, `PushError`, `PUSH_STREAM_TYPE` |
| Streaming bodies | `core.net.h3.streaming` | `H3DataSink`, `H3DataDrain`, `H3StreamWriter`, `H3StreamingResponse`, `BytesWriter`, `CallbackWriter` |
| WebTransport | `core.net.h3.webtransport` | `SessionId`, `WtConnectRequest`, `WtSession`, `WtBidirectional`, `WtUnidirectional`, `WebTransportHandler` |
| QPACK encoder / decoder | `core.net.h3.qpack.{encoder, decoder}` | `encode_field_section`, `decode_field_section`, `QpackHeaderField` |
| QPACK session | `core.net.h3.qpack.session` | `QpackSession`, `QpackProgress` |
| QPACK tables | `core.net.h3.qpack.{static_table, dynamic_table}` | `STATIC_TABLE_SIZE` (`99`), `get`, `find`, `DynamicTable`, `DynEntry` |
| QPACK wire primitives | `core.net.h3.qpack.{instructions, integer, huffman}` | Encoder/decoder stream instructions, RFC 9204 §4.1.1 prefixed integers, RFC 7541 §B Huffman |
| Protocol facades | `core.net.h3.{client, server}` | `H3Client`, `ClientOptions`, `H3Server`, `ServerOptions`, `H3Handler` |
| Errors | `core.net.h3.error` | `H3Error`, `H3ErrorCode` (`H3_NO_ERROR` .. `H3_VERSION_FALLBACK`, QPACK codes `0x0200`–`0x0202`) |
| Live QUIC runtime client | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| Live QUIC runtime server | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| Runtime adapters | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `H3_SETTINGS_*` (sourced from `core.net.h3.frame`), `QpackEncoder`, `QpackDecoder`, `Http3Error`, `Http3ErrorCode` (re-export of `core.net.h3.error.H3ErrorCode`) |

## Request and response data

`H3Request.get(authority, path)` and `H3Request.post(authority, path, body)` construct requests, and `.with_header(name, value)` appends fields in insertion order. Each `QpackHeaderField` exposes public `name` and `value` fields. `H3Request.body_bytes()` borrows the payload, and `into_parts()` consumes the request into `(method, scheme, authority, target, headers, body)`.

`H3Connection.send_response(stream_id, &response)` queues a `HEADERS` frame starting with `:status`, a `DATA` frame for nonempty payloads, and a trailing `HEADERS` frame for nonempty trailers with `FIN` set. Call `drain_outbound()` and `StreamWrite.into_parts()` to extract `(stream_id, bytes, fin)`. Peers may deliver bytes incrementally; `take_request()` and `take_response(stream_id)` return completed messages once after `FIN`. Informational `1xx` responses keep the stream open for the final response, while `DATA` before initial `HEADERS` or `FIN` mid-frame return protocol errors.

When bridging to Weft (`core.net.weft.h3_conversion`), targets split at the first `?` (distinguishing absent query `/cogs` from empty query `/cogs?`), authority maps to `host`, repeated headers preserve order, `TRACE` maps to `Method.Trace`, and unrecognized methods return `WeftError.MethodNotAllowed`.

:::note{title="macOS native compiler note"}
The HTTP/3 response conversion and QPACK Huffman decode paths run in the interpreter; native macOS AOT compilation currently rejects the Huffman decoder's fixed-size working array and packed-array reads across control flow in Weft conversion.
:::

## Unified error codes and wire constants

`core.net.http3` reuses the protocol definitions in `core.net.h3` directly rather than duplicating wire tables:

- **`core.net.http3.error`**: unifies error codes via `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;`, so `Http3ErrorCode` and `H3ErrorCode` are the identical type carrying all RFC 9114 §8.1 (`0x0100`–`0x0110`) and RFC 9204 §6 (`0x0200`–`0x0202`) constants along with `Display`, `Debug`, `PartialEq`, and `Eq`.
- **`core.net.http3.frame`**: mounts the RFC 9114 frame-type constants (`FT_DATA`, `FT_HEADERS`, `FT_CANCEL_PUSH`, `FT_SETTINGS`, `FT_PUSH_PROMISE`, `FT_GOAWAY`, `FT_MAX_PUSH_ID`) from `core.net.h3.frame` for `H3FrameType.to_u64` and aliases `H3_SETTINGS_QPACK_MAX_TABLE_CAPACITY`, `H3_SETTINGS_MAX_FIELD_SECTION_SIZE`, and `H3_SETTINGS_QPACK_BLOCKED_STREAMS` directly to `core.net.h3.frame.{SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE, SETTING_QPACK_BLOCKED_STREAMS}`.

## Connection settings and transport facades

- `H3Settings.defaults()` omits `MAX_FIELD_SECTION_SIZE` (`0x06`); call `with_field_section_limit(max)` to advertise an explicit limit (including `0`). Pass settings to `ClientOptions.with_settings` or `ServerOptions.with_settings`.
- In `core.net.h3`, `H3Server.bind` opens a real UDP endpoint (`port 0` assigns an ephemeral port, inspected via `local_addr()`, released via `close().await`), dispatching each completed request to a closure (`run`) or `H3Handler.serve` (`run_with`). For Weft applications, `core.net.weft.h3` wraps `H3Server` with `WeftH3Config` (`server`, `with_max_concurrent_requests`, `with_alpn`, `with_idle_timeout`), `WeftH3Server<H>` (`bind`, `shutdown_token`, `shutdown`, `serve`), and `WeftH3RequestHandler<H>` (implementing `H3Handler`). By contrast, `core.net.h3.client.H3Client` currently wires a stub transport read/write pair — use **`core.net.http3.Http3Client`** for live QUIC client I/O over UDP.
- `H3Client.connect` and `H3Client.connect_resumed` (`core.net.h3.client`) validate HTTPS URLs with a host (defaulting to port `443`, handling bracketed IPv6 literals, stripping userinfo and path from `:authority`), and `connect_resumed` rejects resumed early data exceeding the session ticket's allowance before peer resolution. `Http3Client.connect(peer: &SocketAddr, config: QuicConfig)` connects directly to a resolved `SocketAddr`.

## QPACK (`core.net.h3.qpack` & `core.net.http3.qpack`)

[QPACK](/docs/stdlib/net/http3/qpack) compresses headers using a 99-entry static table, literals/Huffman strings, and an optional dynamic table synchronized over dedicated unidirectional encoder and decoder streams.

- For stateless static-only framing, use `encode_field_section` / `decode_field_section` (or `QpackSession.new(0, 0)`).
- For dynamic table compression, construct `QpackSession.new(encoder_cap, decoder_cap)` (or `core.net.http3.qpack.{QpackEncoder, QpackDecoder}`) and exchange encoder updates and decoder acknowledgements in order. When decoding returns `QpackProgress.Blocked`, retain the header block and retry after applying additional encoder-stream bytes.

## Priorities (`core.net.h3.priority`)

`H3Priority` models RFC 9218 urgency (`0..=7`, `0` highest, default `3`) and incremental delivery (`Bool`, default `false`). Its fields are private; read them through `urgency(&self) -> UInt8`, `is_incremental(&self) -> Bool`, and compare priority order with `beats(&self, other: &H3Priority) -> Bool`:

```verum
mount core.net.h3.priority.{H3Priority, parse_header};

fn inspect_priority() {
    let p = parse_header("u=1, i".as_bytes())
        .unwrap_or(H3Priority.default());

    assert_eq(p.urgency(), 1_u8);
    assert(p.is_incremental());
    assert(p.beats(&H3Priority.default()));
}
```

`H3Priority` is advisory; schedulers and Weft's `core.net.weft.h3_priority.PrioritySlot` consume it explicitly.

## Protocol invariants

| Invariant | Module |
| --- | --- |
| Dynamic table byte occupancy never exceeds negotiated capacity; referenced entries are not evicted | `core.net.h3.qpack.dynamic_table` |
| Canonical RFC 7541 Appendix B Huffman decoder rejects EOS symbols and invalid padding | `core.net.h3.qpack.huffman` |
| Control, push, and QPACK unidirectional stream types are validated before frame dispatch | `core.net.h3.{frame, connection}` |

## Deep-dive pages

- [Frames (RFC 9114 §7)](/docs/stdlib/net/http3/frames) — all frame variants, stream-type prefixes, legality rules, `SETTINGS` IDs, `GOAWAY`.
- [QPACK (RFC 9204)](/docs/stdlib/net/http3/qpack) — prefixed integers, static/dynamic tables, encoder/decoder stream instructions, Huffman codec, session API.
- [Priority (RFC 9218)](/docs/stdlib/net/http3/priority) — `H3Priority`, `PriorityUpdate`, Structured-Header parsing, and Weft `PrioritySlot`.
- [Server push (RFC 9114 §4.6)](/docs/stdlib/net/http3/server-push) — `PushEmitter`, `PushReservation`, `MAX_PUSH_ID`, and `CANCEL_PUSH`.

## Status

| Submodule | Status | Conformance suite |
| --- | --- | --- |
| `core.net.h3` (umbrella) | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.h3.error` | **stable** | [core-tests/net/h3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3/error) |
| `core.net.http3` (umbrella) | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.h3.{frame, settings, request, connection, client, server, streaming, webtransport, priority, push}` & `core.net.h3.qpack.*` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3.error` | **partial** | [core-tests/net/http3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/error) |

## See also

- [`core.net.quic`](/docs/stdlib/net/quic/) — QUIC v1 transport carrying HTTP/3 streams.
- [`core.net.tls13`](/docs/stdlib/net/tls/) — TLS 1.3 handshake negotiating ALPN `"h3"`.
- [`core.net.http2`](/docs/stdlib/http2) — HTTP/2 + HPACK sharing the Huffman codebook.
- [`core.net.weft`](/docs/stdlib/net/weft/overview) — HTTP server framework integrating HTTP/3 handlers and priorities.
