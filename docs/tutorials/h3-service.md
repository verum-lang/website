---
sidebar_position: 5
title: Build a verified HTTP/3 service
description: End-to-end walkthrough — TLS 1.3 cert setup, QUIC server bind, request handling, streaming, and observability — on the pure-Verum Weft and HTTP/3 stack.
---

# Build a verified HTTP/3 service

:::note{title="Transport coverage"}
The server accepts encrypted QUIC streams on its UDP socket. A client that trusts the certificate can negotiate `h3`, send multiple requests, and receive a response on each request stream.
:::

**Time: 75 minutes. Prerequisites: [Hello, World](/docs/getting-started/hello-world),
[HTTP/3 server recipe](/docs/cookbook/h3-server), [Refinement patterns](/docs/cookbook/refinements).**

We'll build `tickr` — a compact HTTP/3 service with health and
Prometheus metrics endpoints plus a validated subscription endpoint.
Along the way we'll:

- Generate a self-signed Ed25519 TLS 1.3 certificate and configure
  `ServerOptions`.
- Bind `H3Server` and implement `H3Handler` over `H3Request` and
  `H3Response`.
- Model subscription topics as refinement types (not raw strings).
- Implement streaming response bodies with `H3StreamingResponse`,
  `H3StreamWriter`, and `H3DataSink`.
- Expose Prometheus metrics with `WeftMetricsRegistry` and `MetricsLayer`
  and bridge Weft applications to HTTP/3 via `WeftH3Server`.

The entire stack is pure Verum — no external TLS or QUIC library.
Every wire byte flows through `core.net.tls13.handshake`,
`core.net.quic.frame`, and `core.net.h3.qpack`, backed by V1–V10
verification theorems.

## Quick Start {#quick-start}

Exercise `tickr`'s pure HTTP/3 route handler and refined `TopicName` domain
type offline before wiring TLS and UDP sockets:

```verum
mount core.net.h3.request.{H3Request, H3Response};

type TopicName is Text { self.len() > 0 };

fn route_tickr(req: H3Request) -> H3Response {
    let (_, _, _, path, _, _) = req.into_parts();
    if path == "/health" {
        H3Response.status(200_u16).with_header("content-type", "text/plain")
    } else if path == "/metrics" {
        H3Response.status(200_u16).with_header("content-type", "text/plain")
    } else {
        H3Response.status(404_u16)
    }
}

fn main() {
    let topic: TopicName = "orders.v1";
    assert_eq(topic, "orders.v1");

    let health = route_tickr(H3Request.get("tickr.local", "/health"));
    assert_eq(health.status, 200_u16);
    let miss = route_tickr(H3Request.get("tickr.local", "/unknown"));
    assert_eq(miss.status, 404_u16);
    print(f"h3-service ok: health={health.status}, miss={miss.status}");
}
```

## 1. Scaffold

```bash
$ verum new tickr
$ cd tickr
```

`verum.toml`:

```toml
[cog]
name    = "tickr"
version = "0.1.0"

[language]
profile = "application"
```

The `core` standard library is built into the toolchain (`verum new` also writes `stdlib = "0.1"` under `[dependencies]` by default for manifest version pinning, but `core.*` modules resolve automatically without adding extra dependencies).

## 2. Self-signed certificate

Generate a TLS 1.3 certificate and private key signed with Ed25519 — the
default signature algorithm preferred by Verum's TLS 1.3 handshake
(`core.net.tls13`):

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

This creates `tls/cert.pem` (a single-certificate chain) and
`tls/key.pem` (an Ed25519 private key). Verify with
`openssl x509 -in tls/cert.pem -noout -text` — the signature algorithm
reads `ED25519` and both SANs are listed. For production deployments,
provision CA-signed certificates (for example via an external ACME
client) and load the PEM chain with
`core.security.x509.credential.Certificate.from_pem_chain`.

## 3. Domain types

Subscriptions are addressed by a topic name. Topics must be lowercase
ASCII slugs of 1 to 64 bytes — model that as a refinement type so
invalid strings are rejected at the boundary:

```verum
mount core.text.Text;

public type TopicName is Text where
    self.len() >= 1
    && self.len() <= 64
    && self.chars().all(|c|
        (c >= 'a' && c <= 'z')
        || (c >= '0' && c <= '9')
        || c == '-'
        || c == '_');

public fn parse_topic(raw: Text) -> Result<TopicName, Text> {
    if raw.len() >= 1
        && raw.len() <= 64
        && raw.chars().all(|c|
            (c >= 'a' && c <= 'z')
            || (c >= '0' && c <= '9')
            || c == '-'
            || c == '_')
    {
        Result.Ok(raw)
    } else {
        Result.Err("topic must be 1..=64 chars of [a-z0-9_-]")
    }
}
```

Once a `TopicName` is constructed, downstream handlers do not need to
re-validate it — the refinement travels with the type.

## 4. Server scaffold

Build `ServerOptions` with a leaf-first DER certificate chain (loaded
via `Certificate.from_pem_chain` and converted with `.der_bytes()`) and
a `Heap<dyn CertSigner>` that signs the TLS 1.3 handshake transcript.
With those options, `H3Server.bind` opens the UDP socket:

```verum
mount core.net.h3.server.{H3Server, H3ServerError, ServerOptions};

async fn bound_port(options: ServerOptions) -> Result<Int, H3ServerError> {
    let address: Text = "127.0.0.1:0";
    let server = H3Server.bind(&address, options).await?;
    let port = server.local_addr().port();
    server.close().await?;
    Result.Ok(port)
}
```

## 5. Request handling

A synchronous callback `fn(H3Request) -> H3Response` can be passed to
`server.run`. For asynchronous handlers, implement `H3Handler.serve` and
pass a `Heap<dyn H3Handler>` to `server.run_with`.

`H3Request` keeps its fields private and transfers ownership via
`req.into_parts()` (or borrows the payload via `req.body_bytes()`).
`H3Response` exposes `H3Response.ok(body: List<Byte>)`,
`H3Response.status(code: UInt16)`, and chainable
`.with_header(name: Text, value: Text)`:

```verum
mount core.net.h3.request.{H3Method, H3Request, H3Response};
mount core.net.h3.server.H3Handler;
mount core.net.weft.metrics.WeftMetricsRegistry;
mount self.domain.parse_topic;

public type TickrHandler is {
    public metrics: Shared<WeftMetricsRegistry>,
};

implement H3Handler for TickrHandler {
    async fn serve(&self, req: H3Request) -> H3Response {
        let (method, _scheme, _authority, path, _headers, body) = req.into_parts();
        self.metrics.counter(&Text.from("tickr_requests_total")).incr();

        match (method, path.as_str()) {
            (H3Method.Get, "/healthz") =>
                H3Response.ok("ok".into_bytes())
                    .with_header("content-type", "text/plain; charset=utf-8"),

            (H3Method.Get, "/metrics") => {
                let text = self.metrics.render_prometheus();
                H3Response.ok(text.into_bytes())
                    .with_header("content-type", "text/plain; version=0.0.4")
            }

            (H3Method.Post, "/subscribe") =>
                handle_subscribe(body).await,

            _ =>
                H3Response.status(404_u16),
        }
    }
}

async fn handle_subscribe(body: List<Byte>) -> H3Response {
    let raw = match Text.from_utf8(body.as_slice()) {
        Result.Ok(t)  => t.trim(),
        Result.Err(_) => return H3Response.status(400_u16),
    };
    let topic = match parse_topic(raw) {
        Result.Ok(t)  => t,
        Result.Err(_) => return H3Response.status(400_u16),
    };

    let ack = f"data: {{\"subscribed\":\"{topic}\"}}\n\n";
    H3Response.ok(ack.into_bytes())
        .with_header("content-type", "text/event-stream")
        .with_header("cache-control", "no-cache")
}
```

## 6. Streaming responses

:::caution{title="Buffered H3Handler.serve vs streaming H3StreamingResponse"}
`H3Handler.serve` returns a buffered `H3Response`, which owns its full
body as `List<Byte>`. Long-lived or chunked bodies — such as Server-Sent
Events or large downloads — use `H3StreamingResponse`, `H3StreamWriter`,
and `H3DataSink` from `core.net.h3.streaming`. The module also ships
`BytesWriter` (wrapping an owned `List<Byte>`) and `CallbackWriter`
(pulling chunks from a `fn() -> Maybe<List<Byte>> + Send` callback).
:::

Implement `H3StreamWriter` to emit SSE events into an `H3DataSink` with
flow-control backpressure:

```verum
mount core.net.h3.error.H3Error;
mount core.net.h3.streaming.{H3DataSink, H3StreamWriter, H3StreamingResponse};
mount self.domain.TopicName;

public type TopicEventWriter is {
    public topic:  TopicName,
    public events: List<Text>,
};

implement H3StreamWriter for TopicEventWriter {
    async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error> {
        for payload in &self.events {
            let frame = f"data: {{\"topic\":\"{self.topic}\",\"event\":{payload}}}\n\n";
            sink.write_text(&frame).await?;
        }
        Result.Ok(())
    }
}

public fn sse_response(topic: TopicName, events: List<Text>) -> H3StreamingResponse {
    let writer = Heap.new(TopicEventWriter { topic, events }) as Heap<dyn H3StreamWriter>;
    H3StreamingResponse.ok(writer)
        .with_header("content-type", "text/event-stream")
        .with_header("cache-control", "no-cache")
}
```

## 7. Backpressure

`H3DataSink.with_drain(initial_credit, token)` returns a writer
(`H3DataSink`) and a transport handle (`H3DataDrain`) sharing one byte
window. The writer accepts a borrowed slice with `write`, UTF-8 text
with `write_text`, or an owned byte list with `write_chunk`. When an
input exceeds the available credit, the writer queues a prefix and
awaits additional credit.

The transport calls `take_pending()` to drain queued bytes in order.
After writing them to the QUIC stream, it returns credit with
`acknowledge(count)`. Cancelling the drain or its `CancellationToken`
causes a waiting writer to return `Result.Err(H3Error.StreamCancelled)`.

The Weft HTTP/3 adapter uses this window while emitting streaming
responses, then emits trailers and closes the stream once the writer
returns `Result.Ok(())`.

## 8. Observability and Weft integration

Metrics are collected through `core.net.weft.metrics`:
`WeftMetricsRegistry` tracks named counters (`counter`) and millisecond
latency histograms (`histogram`), renders Prometheus text exposition via
`render_prometheus()`, and exposes deterministic snapshots via
`counter_snapshot()` and `histogram_snapshot()`.

When serving a Weft `Handler` or `Router` over HTTP/3, wrap it in
`MetricsLayer` and mount it on `WeftH3Server` (`core.net.weft.h3`):

```verum
mount core.net.weft.h3.{WeftH3Config, WeftH3Server};
mount core.net.weft.metrics.{MetricsLayer, WeftMetricsRegistry};
mount core.net.weft.service.Layer;
mount core.net.weft.router.Router;
mount core.net.tls13.handshake.server_sm.CertSigner;

async fn serve_weft_h3(
    router: Router,
    cert_chain: List<List<Byte>>,
    signer: Heap<dyn CertSigner>,
) -> Result<(), Text> {
    let (metrics_layer, _registry) = MetricsLayer.with_new_registry();
    let app = metrics_layer.wrap(router);

    let cfg = WeftH3Config.server(cert_chain, signer)
        .with_max_concurrent_requests(10_000);
    let server = WeftH3Server.bind(&"0.0.0.0:8443", app, cfg).await?;
    server.serve().await
}
```

Wire-level traces fan out through `core.tracing` — QUIC packet
processing, TLS handshake flights, and QPACK table updates emit spans
without extra instrumentation inside handler code.

## 9. Test it

```bash
$ verum run src/main.vr &
tickr listening on 0.0.0.0:8443

# In another terminal — using curl with HTTP/3.
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"subscribed":"weather"}

$ curl --http3-only -k https://localhost:8443/metrics
# TYPE tickr_requests_total counter
tickr_requests_total 3
```

The `--http3-only` flag forces the QUIC + HTTP/3 path. Every wire byte
flows through Verum's pure-Verum TLS 1.3, QUIC, and QPACK modules,
which conform to RFC 9001 Appendix A test vectors for interop with
standard HTTP/3 clients.

## 10. What's verified, what isn't

Protocol invariants backed by theorem coverage:

| Theorem | What it proves |
|---------|----------------|
| V1 | `derive_secret(s, L1, c) ≠ derive_secret(s, L2, c)` for distinct labels |
| V2 | KeyUpdate generation counter is monotonic, peer gap ≤ 1 |
| V3 | `AckRanges.insert(pn)` preserves non-overlap + descending |
| V4 | PN space `next_pn > largest_acked` always holds |
| V5 | NewReno `cwnd ≥ 2 × MAX_DATAGRAM_SIZE` invariant |
| V6 | Active CID count ≤ `active_connection_id_limit` |
| V7 | Anti-amplification budget ≤ 3× received bytes |
| V8 | AEAD record `seq` strictly monotonic per direction |
| V9 | Transport params bounds (RFC 9000 §18.2) |
| V10 | X.509 chain validation: nonempty + signature-edge complete |

What you still own as the application author:

- Topic and payload schema validation (refinement types help, and you
  define the predicates).
- Authorization (inject `using [Auth]` from `core.context.standard` or
  enforce access checks in your handler/middleware).
- Storage semantics if you persist subscription state.

## See also

- [HTTP/3 server cookbook](/docs/cookbook/h3-server) — terser version
  of this example.
- [QUIC packets](/docs/stdlib/net/quic/packets) — the wire format
  every emitted byte conforms to.
- [TLS 1.3 handshake](/docs/stdlib/net/tls/handshake) — what runs on
  the first flight.
- [Verification → refinement reflection](/docs/verification/refinement-reflection)
  — how the theorems above are checked.
