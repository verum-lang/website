---
sidebar_position: 38
title: QUIC, HTTP/3 & TLS 1.3 Stack
description: Overview of Verum's pure-Verum QUIC v1 (RFC 9000/9001/9002), TLS 1.3 (RFC 8446), and HTTP/3 (RFC 9114) + QPACK (RFC 9204) transport stack.
status: partial
status_detail: "Pure-Verum TLS 1.3 (including client/server handshake state machines and typed-state TlsClient/TlsServer sessions), QUIC v1, HTTP/3/QPACK wire codecs, and Weft HTTP/3 and TLS server adapters are implemented across core.net.{tls13, quic, h3, http3, weft}; conformance spans stable wire-constant/codec submodules and partial runtime coverage."
---

# QUIC, HTTP/3 & TLS 1.3 Stack

Verum ships a complete, pure-Verum modern transport stack at **Ring 5 — domain** (`core/rings.toml`), built on Ring 1.5 cryptographic primitives (`core.security.{aead, cipher, ecc}`, `core.security.kdf.{hkdf, pbkdf2}`, `core.hash`, `core.mac`) and V-LLSI UDP/TCP sockets without external C TLS or QUIC libraries.

## Choosing a transport layer {#choosing-a-transport-layer}

| Need | Use | Module |
| --- | --- | --- |
| Application HTTP/3 client or server over QUIC v1 with QPACK header compression | `Http3Client`, `Http3Server` | `core.net.http3` |
| Raw multiplexed bidirectional/unidirectional QUIC v1 streams over UDP | `QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig` | `core.net.quic` |
| Encrypted TLS 1.3 byte streams over TCP | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `TlsConfig` | `core.net.tls` |
| Deterministic sans-I/O protocol state machines for custom event loops, proxies, or DST | `core.net.tls13.*`, `core.net.quic.{packet, frame, recovery}`, `core.net.h3.*` | Sans-I/O wire engines |
| HTTP/2 over TCP+TLS or full Weft HTTP/1.1–3 server routing | [`core.net.http2`](./http2) or [`core.net.weft`](/docs/stdlib/net/weft/overview) | Sibling HTTP modules |

## Protocol layering

```mermaid
flowchart TB
    APP["Application / Weft Server (core.net.weft.{http3, h3})"]
    H3["HTTP/3 + QPACK (core.net.http3 runtime & core.net.h3 wire engine)"]
    QUIC["QUIC v1 Transport (core.net.quic: streams, packets, recovery, CC)"]
    TLS["TLS 1.3 Handshake & Key Schedule (core.net.tls13)"]
    UDP["UDP Transport (core.net.udp / core.net.quic.transport)"]
    SYS["V-LLSI Platform Syscalls (core.sys)"]

    APP --> H3
    H3 --> QUIC
    QUIC <--> TLS
    QUIC --> UDP
    UDP --> SYS
```

Unlike TCP+TLS where TLS frames records directly over a byte stream, QUIC carries TLS 1.3 handshake messages inside `CRYPTO` frames and uses the TLS 1.3 key schedule (`core.net.tls13.keyschedule`) to derive QUIC packet-protection and header-protection keys (`core.net.quic.crypto`).

## Quick start: HTTP/3 client request

`core.net.http3.Http3Client` opens a QUIC v1 connection (negotiating ALPN `"h3"`), establishes the HTTP/3 control and QPACK unidirectional streams, and sends requests over bidirectional QUIC streams:

```verum
mount core.net.addr.{SocketAddr};
mount core.net.http.{Method};
mount core.net.http2.hpack.{HeaderField};
mount core.net.quic.{QuicConfig};
mount core.net.http3.{Http3Client, Http3Error};

async fn fetch_h3(peer: &SocketAddr) -> Result<Text, Http3Error> {
    let config = QuicConfig.client(&"example.com")
        .with_alpn(&["h3"]);

    let client = Http3Client.connect(peer, config).await?;
    let headers: List<HeaderField> = List.new();
    let resp = client.request(Method.Get, &"/health", &headers, b"").await?;
    let body = Text.from_utf8_lossy(resp.body.as_slice());
    client.close().await?;
    Result.Ok(body)
}
```

For raw multiplexed QUIC streams without HTTP/3 framing, connect with `core.net.quic.QuicConnection.connect(&peer, config)` and open streams with `conn.open_bidi_stream().await` or `conn.open_uni_stream().await`.

## Runnable quick start {#quick-start}

You can exercise the sans-I/O QUIC configuration, connection-ID validation, and HTTP/3 settings primitives locally without opening a socket:

```verum
mount core.net.h3.settings.{H3Settings};
mount core.net.quic.{QuicConfig};
mount core.net.quic.connection_id.{ConnectionId};

fn main() {
    let _cfg = QuicConfig.client(&"example.com").with_alpn(&["h3"]);
    let cid = ConnectionId.from_bytes(b"h3-demo").unwrap();
    let settings = H3Settings.defaults().with_field_section_limit(16_384_u64).unwrap();
    assert_eq(cid.len(), 7);
    assert_eq(settings.field_section_limit(), Maybe.Some(16_384_u64));
    print(f"quic-http3 overview ok: cid={cid.len()}B\n");
}
```

## Reference sections

Each protocol layer has a dedicated multi-page reference mirroring the `core.net.*` module tree:

| Layer | Module(s) | Reference section | Subpages |
| --- | --- | --- | --- |
| **TLS 1.3** | `core.net.tls13` (and `core.net.tls` stream wrapper) | [`core.net.tls13`](/docs/stdlib/net/tls/) | [Handshake](/docs/stdlib/net/tls/handshake), [Extensions](/docs/stdlib/net/tls/extensions), [Key schedule](/docs/stdlib/net/tls/keyschedule), [Record layer](/docs/stdlib/net/tls/record-layer) |
| **QUIC v1** | `core.net.quic` | [`core.net.quic`](/docs/stdlib/net/quic/) | [Frames](/docs/stdlib/net/quic/frames), [Packets](/docs/stdlib/net/quic/packets), [Crypto](/docs/stdlib/net/quic/crypto), [Transport params](/docs/stdlib/net/quic/transport-params), [Recovery](/docs/stdlib/net/quic/recovery) |
| **HTTP/3 & QPACK** | `core.net.h3` & `core.net.http3` | [`core.net.h3` / `core.net.http3`](/docs/stdlib/net/http3/) | [Frames](/docs/stdlib/net/http3/frames), [QPACK](/docs/stdlib/net/http3/qpack), [Priority](/docs/stdlib/net/http3/priority), [Server push](/docs/stdlib/net/http3/server-push) |

## High-level runtime vs sans-I/O protocol engines

| Layer | High-level async runtime API | Sans-I/O wire & state-machine engine |
| --- | --- | --- |
| **TLS 1.3** | `core.net.tls.{TlsStream, TlsConnector, TlsAcceptor, TlsConfig}` | `core.net.tls13.{record, keyschedule, handshake, session}` |
| **QUIC v1** | `core.net.quic.{QuicConnection, QuicListener, QuicStream, QuicConfig}` | `core.net.quic.{packet, frame, crypto, recovery, stream_sm, connection_sm, api, transport}` |
| **HTTP/3** | `core.net.http3.{Http3Client, Http3Server}` | `core.net.h3.{connection, frame, settings, priority, push, streaming, webtransport, qpack, client, server}` |

Choose the high-level runtime APIs when writing network applications. Use the sans-I/O protocol engines directly when embedding into custom event loops, writing deterministic simulation tests, or building proxies and protocol analyzers.

## Cookbook examples

- [`quic-client`](/docs/cookbook/quic-client) — opening a QUIC v1 connection and exchanging bidirectional stream data.
- [`quic-server`](/docs/cookbook/quic-server) — binding a `QuicListener` and accepting multiplexed streams.
- [`h3-client`](/docs/cookbook/h3-client) — issuing HTTP/3 requests over QUIC.
- [`h3-server`](/docs/cookbook/h3-server) — serving HTTP/3 responses with `Http3Server`.

## Status

| Layer / module | Status | Conformance suite |
| --- | --- | --- |
| `core.net.tls` | **partial** | [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| `core.net.tls13` | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) — records, key schedule, `ClientSm` / `ServerSm` handshakes, and typed-state `TlsClient` / `TlsServer` sessions |
| `core.net.quic` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.h3` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3` | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.weft.{h3, tls}` | **partial** | [core-tests/net/weft/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/h3) and [core-tests/net/weft/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/tls) — `WeftH3Config` / `WeftH3RequestHandler` and `TlsHttp1Runner` |

## See also

- [`core.net`](/docs/stdlib/net) — networking overview, TCP, UDP, DNS, HTTP/1.1, and TLS stream wrapper.
- [`core.net.http2`](/docs/stdlib/http2) — HTTP/2 framing and HPACK over TCP+TLS.
- [`core.net.weft`](/docs/stdlib/net/weft/overview) — HTTP server framework with HTTP/1.1, HTTP/2, and HTTP/3 integration.
