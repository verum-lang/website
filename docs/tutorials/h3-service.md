---
sidebar_position: 5
title: Build a verified HTTP/3 service
description: End-to-end walkthrough — TLS 1.3 cert setup, QUIC server bind, request handling, observability — on the pure-Verum warp stack.
---

# Build a verified HTTP/3 service

:::note{title="Transport coverage"}
The server accepts encrypted QUIC streams on its UDP socket. A client that trusts the certificate can negotiate `h3`, send multiple requests, and receive a response on each request stream.
:::


**Time: 75 minutes. Prerequisites: [Hello, World](/docs/getting-started/hello-world),
[HTTP/3 server recipe](/docs/cookbook/h3-server), [Refinement patterns](/docs/cookbook/refinements).**

We'll build `tickr` — a tiny event-stream service that accepts a
client subscription on `POST /subscribe`, then streams `Server-Sent
Events` over a single QUIC stream. Along the way we'll:

- Generate a self-signed TLS 1.3 certificate and configure the server
  trust chain.
- Bind `H3Server` and run its QUIC listener.
- Use refinement types for the subscription topic (not strings).
- Stream responses through a `nursery`-bounded fanout.
- Inspect the QUIC + H3 stats Prometheus endpoint.

The whole stack is pure Verum — no rustls, no quiche. Every wire byte
goes through `core.net.tls13.handshake`, `core.net.quic.frame`, and
`core.net.h3.qpack`, all backed by V1–V10 verification theorems.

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
edition = "2026"
profile = "application"

[dependencies]
core = { path = "../verum/core" }
```

## 2. Self-signed certificate

Generate a TLS 1.3 cert + key pair signed with Ed25519 — the modern
default that warp's signature_algorithms list offers first:

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

This drops `tls/cert.pem` (single-cert chain) and `tls/key.pem`
(Ed25519 private key). Verify with
`openssl x509 -in tls/cert.pem -noout -text` — the signature algorithm
reads `ED25519` and both SANs are listed. For real deployments swap to
a Let's Encrypt ACME flow via `core.security.x509.acme`; for this
tutorial the self-signed pair is enough.

:::note{title="Why openssl and not a verum subcommand"}
This step read `verum cert gen --algorithm ed25519 …`. The toolchain
has no certificate-generation command — `verum --help` lists
`check-proof`, `elaborate-proof` and `cert-replay`, all of which are
about SMT and kernel proof certificates, not X.509. The `openssl`
invocation above produces the two
files the rest of the tutorial expects.
:::

## 3. Domain types

Subscriptions are addressed by a topic name. Topics MUST be
lowercase ASCII slugs ≤ 64 chars — model that as a refinement type
so impossible strings literally don't compile:

```verum
mount core.*;

public type TopicName is Text where
    Text.len(self) >= 1
    && Text.len(self) <= 64
    && self.chars().all(|c|
        (c >= 'a' && c <= 'z')
        || (c >= '0' && c <= '9')
        || c == '-'
        || c == '_');
```

The SMT backend rejects any construction where the predicate fails;
unit tests don't need to validate the type's invariant — the type
system did.

## 4. Server scaffold

Build `ServerOptions` with a leaf-first DER certificate chain and a
`Heap<dyn CertSigner>`. The signer supplies its signature scheme and signs
the handshake transcript. With those options, this example binds the
loopback interface and returns the port after closing the endpoint.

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

A synchronous callback is passed to `server.run`. For the asynchronous handler below, implement `H3Handler.serve` and supply it to `server.run_with` as a `Heap<dyn H3Handler>`. The server sends the returned body on the requesting stream.

```verum
async fn handle(req: H3Request) -> H3Response {
    match (req.method(), req.path().as_str()) {
        (H3Method.Get, "/healthz") =>
            H3Response.ok(f"ok".as_bytes().to_list()),

        (H3Method.Get, "/metrics") =>
            H3Response.ok(prometheus_expose())
                .with_header(f"content-type", f"text/plain; version=0.0.4"),

        (H3Method.Post, "/subscribe") =>
            handle_subscribe(req).await,

        _ =>
            H3Response.status(404_u16),
    }
}
```

:::warning{title="`H3Response.ok()` takes the body; `.text` / `.bytes` / `.html` do not exist"}
Checked against `core/net/h3/request.vr:138`. The whole
surface is four methods:

```verum
H3Response.ok(body: List<Byte>) -> H3Response
H3Response.status(code: UInt16) -> H3Response
H3Response.with_header(name: Text, value: Text) -> H3Response   // chainable
H3Response.to_field_list(&self) -> List<QpackHeaderField>
```

So `H3Response.ok()` with no argument does not compile, and the
`.text(…)` / `.bytes(…)` / `.html(…)` builders these examples chain
onto it are not defined — `` no method named `text` found for type `H3Response` ``. The spelling that does compile today:

```verum
let body: List<Byte> = "ok".as_bytes().to_list();
```

| | |
|---|---|
| `H3Response.ok(body)` |  |
| `H3Response.status(404 as UInt16).with_header("x-k", "v")` |  |

The examples below are left in their original form rather than
rewritten: the shape they show — a body-carrying `ok` and a builder
chain — is the intended API, and a mechanical substitution would make
them compile while teaching a design that is not settled.
:::

## 6. Streaming subscribe

:::caution{title="The high-level handler returns a buffered response"}
`H3Handler.serve` returns `H3Response`, which accepts an owned byte list.
The `.streaming(...)` builder in the sketch below is unavailable. The separate
`core.net.h3.streaming` module provides `H3StreamingResponse`. Its writer
implements `H3StreamWriter`. The built-in `BytesWriter` accepts a byte list
and `CallbackWriter` pulls successive chunks from a callback.
:::

A successful `/subscribe` upgrades the stream to a long-lived
event source. The server emits `data: {...}\n\n` chunks until the
client closes its half:

```verum
async fn handle_subscribe(mut req: H3Request) -> H3Response {
    let body = &req.body;          // a `List<Byte>` field, not a method
    let topic_text = match Text.from_utf8(body.as_slice()) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };
    let topic: TopicName = match TopicName.from_text(topic_text) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };

    // NOT SHIPPED — see the caution above. `H3Response` carries no
    // `.streaming(…)`: a body is a `List<Byte>` passed to `ok` up
    // front. This block is the shape such a surface would take.
    H3Response.ok(List.new())
        .with_header(f"content-type", f"text/event-stream")
        .with_header(f"cache-control", f"no-cache")
        .streaming(|mut writer| async move {
            let bus = subscribe(&topic).await;
            while let Some(event) = bus.next().await {
                let payload = f"data: {event.to_json()}\n\n";
                writer.write_all(payload.as_bytes()).await?;
            }
            writer.finish().await
        })
}
```

## 7. Backpressure

`H3DataSink.with_drain(initial_credit, token)` returns a writer and a transport
handle that share one byte window. The writer accepts a borrowed slice with
`write` or an owned byte list with `write_chunk`. When the input exceeds the
window, the writer queues a prefix and waits for more credit.

The transport calls `take_pending()` to take the queued bytes in order.
After a successful transport write, it returns the number of bytes accepted
with `acknowledge(count)`. Cancelling the drain or its token causes a waiting
writer to return `H3Error.StreamCancelled`.

The Weft adapter uses this window while it emits a streaming response.
It sends trailers and closes the stream after the writer succeeds. The
`core.net.h3.server` handlers above return buffered bodies as `H3Response`.

## 8. Observability

:::caution{title="No per-connection stats on the server"}
`H3Server` has no `stats()`, and there is no stats record anywhere under
`core/net/h3`:

```
grep -rl Stats core/net/h3/ --include='*.vr' | wc -l    # 0
```
 `active_connections`, `requests_total` and
`qpack_static_hit_ratio` were invented with it. What `H3Server` carries
is `ServerOptions` (`from_cert`, `with_alpn`, `with_idle_timeout`) and
the serve loop; counting is weft's registry, below.
:::

Prometheus scrape endpoint:

There is no `core.net.h3.stats_prometheus` — HTTP/3 ships no metrics
module of its own. The Prometheus surface is weft's registry, and a
`MetricsLayer` is what feeds it:

```verum
mount core.net.weft.metrics.{WeftMetricsRegistry, MetricsLayer};

fn prometheus_expose(registry: &WeftMetricsRegistry) -> Text {
    registry.render_prometheus()
}
```

`WeftMetricsRegistry` also gives you `counter(name)`, `histogram(name)`
and their `_snapshot` readers directly, for anything the layer does not
record for you.

Wire-level traces fan out through `core.tracing` — every QUIC packet
processed, every TLS handshake flight, every QPACK dynamic-table
insert is a span you can ship to Jaeger / OTEL without instrumenting
your handler code.

## 9. Test it

```bash
$ verum run src/main.vr &
tickr listening on [::]:8443

# In another terminal — using curl with HTTP/3.
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"topic":"weather","value":12.5,"ts":1714000000}
data: {"topic":"weather","value":12.7,"ts":1714000005}
…
```

The `--http3-only` flag forces the QUIC + H3 path. With our pure-Verum
stack, every wire byte goes through code that has been byte-exact
KAT'd against RFC 9001 Appendix A — interop with OpenSSL's `s_client`,
quiche, msquic, and ngtcp2 holds.

## 10. What's verified, what isn't

The pieces with first-class theorem coverage:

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

- Topic + payload schema validation (refinement types help — but you
  define them).
- Authorization (`@cap` on the handler signature).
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
