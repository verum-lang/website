---
title: HTTP/3 client
description: Send HTTP/3 requests over QUIC with core.net.http3.Http3Client and configure low-level HTTP/3 settings, framing, and requests with core.net.h3.
---

# HTTP/3 client

Verum provides HTTP/3 client tooling at two layers:

- **`core.net.http3.client.Http3Client`** — end-to-end pure-Verum HTTP/3 client over `QuicConnection` (RFC 9114 + RFC 9204 QPACK), ready to dial live QUIC servers and exchange HTTP/3 requests and responses.
- **`core.net.h3`** — canonical wire-level HTTP/3 framing (`core.net.h3.frame`), `SETTINGS` (`H3Settings`), `H3Request` / `H3Response`, `H3Connection`, and the in-memory `core.net.h3.client.H3Client` facade.

`core.net.http3.error.Http3ErrorCode` is a direct re-export of
`core.net.h3.error.H3ErrorCode`, and frame / `SETTINGS` wire constants live in
`core.net.h3.frame`.

## Quick Start {#quick-start}

Configure RFC 9114 `H3Settings`, build an `H3Request`, encode it into QPACK
header fields, and parse it back with `parse_request_from_fields`:

```verum
mount core.net.h3.request.{H3Request, parse_request_from_fields};
mount core.net.h3.settings.{H3Settings};

fn main() {
    let settings = H3Settings.defaults()
        .with_field_section_limit(16384_u64)
        .unwrap();
    assert_eq(settings.field_section_limit(), Maybe.Some(16384_u64));

    let req = H3Request.get("api.verum-lang.org", "/v1/health")
        .with_header("accept", "application/json");
    let fields = req.to_field_list();
    let parsed = parse_request_from_fields(&fields, List.new()).unwrap();
    let (_, _, authority, path, _, _) = parsed.into_parts();
    assert_eq(authority, "api.verum-lang.org");
    assert_eq(path, "/v1/health");
    print(f"h3-client ok: {authority}{path}");
}
```

## End-to-end HTTP/3 requests with `Http3Client`

`Http3Client.connect(&peer, config).await?` establishes a QUIC connection
(adding ALPN `"h3"` automatically if `config.alpn` is empty), opens the three
RFC 9114 §6.2 unidirectional streams (control with `SETTINGS`, QPACK encoder,
and QPACK decoder), and returns a reusable client handle.

Issue requests with `client.request(method, &path, &headers, body_slice).await?`
and close cleanly with `client.close().await?`:

```verum
mount core.collections.list.{List};
mount core.net.addr.{SocketAddr};
mount core.net.dns.{resolve_async};
mount core.net.http.{Method};
mount core.net.http2.hpack.{HeaderField};
mount core.net.http3.client.{Http3Client, Http3Response};
mount core.net.quic.{QuicConfig};
mount core.time.duration.{Duration};

async fn fetch_and_post(host: &Text, port: Int) -> Result<Text, Text> {
    let addrs = resolve_async(host, port).await.map_err(|e| f"dns: {e}")?;
    let peer: SocketAddr = addrs.first()
        .ok_or("dns returned no addresses")?;

    let alpn: [Text; 1] = ["h3"];
    let config = QuicConfig.client(host)
        .with_alpn(&alpn)
        .with_max_idle_timeout(Duration.from_secs(30));

    let client = Http3Client.connect(&peer, config)
        .await
        .map_err(|e| f"h3 connect: {e}")?;

    // 1. GET request
    let get_headers: List<HeaderField> = [
        HeaderField.new("accept", "application/json"),
    ];
    let get_resp: Http3Response = client
        .request(Method.Get, &"/v1/health", &get_headers, &[])
        .await
        .map_err(|e| f"h3 GET: {e}")?;
    print(f"GET /v1/health -> {get_resp.status.code()} ({get_resp.body.len()} bytes)");

    // 2. POST request with JSON payload
    let payload: Text = "{\"name\":\"widget\"}";
    let post_headers: List<HeaderField> = [
        HeaderField.new("content-type", "application/json"),
        HeaderField.new("accept", "application/json"),
    ];
    let post_resp: Http3Response = client
        .request(Method.Post, &"/v1/items", &post_headers, payload.as_bytes())
        .await
        .map_err(|e| f"h3 POST: {e}")?;

    let body_text = Text.from_utf8_lossy(post_resp.body.as_slice());

    client.close().await.map_err(|e| f"h3 close: {e}")?;
    Result.Ok(body_text)
}
```

Inspect `Http3Response` directly through its public fields:

| Field | Type | Description |
| --- | --- | --- |
| `status` | `StatusCode` | Decoded HTTP status (`resp.status.code()`, `resp.status.is_success()`). |
| `headers` | `List<HeaderField>` | Response headers in wire order (`h.name()`, `h.value()`). |
| `body` | `List<Byte>` | Complete response payload reassembled from `DATA` frames. |
| `trailers` | `List<HeaderField>` | Trailing headers sent after `DATA`, if any. |

## Handling `Http3Error` and wire error codes

`Http3Client` operations return `Result<T, Http3Error>` (`core.net.http3.error`).
Match on `Http3Error` variants and compare `Http3ErrorCode` against RFC 9114
§8.1 and RFC 9204 §6 constants:

```verum
mount core.net.http3.error.{Http3Error, Http3ErrorCode};

fn is_retryable_h3(err: &Http3Error) -> Bool {
    match err {
        Http3Error.StreamError { code, .. } =>
            code.value() == Http3ErrorCode.H3_REQUEST_REJECTED
                || code.value() == Http3ErrorCode.H3_REQUEST_CANCELLED,
        Http3Error.ConnectionError { code, .. } =>
            code.value() == Http3ErrorCode.H3_EXCESSIVE_LOAD,
        _ => false,
    }
}
```

`Http3Error` variants are `ConnectionError { code, reason }`,
`StreamError { stream_id, code, reason }`, `FrameError(Text)`,
`QpackError(Text)`, `ResponseWriter(H3Error)`, `NeedMore`, and `Closed`.

## Low-level `core.net.h3` settings, requests, and framing

Use `core.net.h3` directly when building custom HTTP/3 state machines,
testing QPACK / frame wire codecs, or driving `H3Connection` over your own
transport.

### Configure a field-section limit

Advertise a 32 KiB limit on uncompressed field sections sent by the peer.
`H3Settings.defaults()` omits the setting (`field_section_limit()` returns
`Maybe.None`). Passing `0_u64` advertises a finite zero-byte limit; values
above `QUIC_VARINT_MAX` (2⁶² − 1) return `H3Error.SettingOutOfRange`.

```verum
mount core.net.h3.settings.{H3Settings};
mount core.net.h3.error.{H3Error};

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Pass the returned settings to `ClientOptions.default().with_settings(settings)`
when configuring the `core.net.h3.client` options struct. `ClientOptions.default()`
starts with an empty trust store (`TrustStore.empty()`), ALPN `[b"h3"]`,
`idle_timeout` of 30 seconds, `connect_timeout` of 10 seconds, and
`verify_hostname: true`; call `ClientOptions.with_system_trust()` to load
system trust anchors when available.

### Build an `H3Request` and inspect an `H3Response`

`H3Request.get(authority, path)` builds an HTTPS GET request. Use
`H3Request.post(authority, path, body)` for an owned `List<Byte>` body and
chain `with_header(name, value)` to add regular headers. `to_field_list()`
emits the four request pseudo-headers (`:method`, `:scheme`, `:authority`,
`:path`) first, followed by regular headers in insertion order.

```verum
mount core.net.h3.request.{H3Request, H3Response};

fn build_json_post(payload: List<Byte>) -> H3Request {
    H3Request.post("api.example.com", "/v1/items", payload)
        .with_header("content-type", "application/json")
}

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

On `H3Response`, `status` is `UInt16`, `body` is `List<Byte>`, and `headers` /
`trailers` are `List<QpackHeaderField>`. Construct responses with
`H3Response.ok(body)` or `H3Response.status(code)` plus `.with_header(name, value)`.

### `H3Client` in-memory facade and resumption checks

:::note{title="Http3Client vs. core.net.h3.client.H3Client"}

Use `core.net.http3.client.Http3Client` (first section above) for live
network requests over QUIC. `core.net.h3.client.H3Client` resolves the peer
address and prepares an in-memory `H3Connection.new_client(opts.settings)`
(exposing `authority()`, `peer_addr()`, and `selected_alpn()`), while its
QUIC send/receive transport hooks are not wired to exchange peer bytes —
calling `send`, `get`, or `post` waits until `opts.idle_timeout` and returns
`H3ClientError.Timeout`.

:::

`H3Client.connect(url_text, opts).await` validates an `https` URL (returning
`H3ClientError.UnsupportedScheme` for any other scheme) and resolves the peer
via `core.net.dns.resolve_async` (or parses a bracketed IPv6 literal directly).
`H3Client.connect_resumed(url_text, opts, session, early_data).await` first
checks `early_data.len()` against `session.early_data_limit()`, returning
`H3ClientError.EarlyDataTooLarge` on overflow before delegating to `connect`.

```verum
public type H3ClientError is
      UrlParse(UrlError)
    | UnsupportedScheme(Text)
    | Resolve(Text)
    | Trust(TrustError)
    | Transport(Text)
    | Handshake(Text)
    | H3Layer(H3Error)
    | Timeout
    | EarlyDataTooLarge(Int)
    | Closed;
```

## See also

- [HTTP/3 module overview](/docs/stdlib/net/http3/) — error codes and connection state machine.
- [HTTP/3 frames](/docs/stdlib/net/http3/frames) — wire frame encoding and `SETTINGS` constants.
- [QPACK](/docs/stdlib/net/http3/qpack) — how request and response headers compress.
- [QUIC client](/docs/cookbook/quic-client) — the underlying `QuicConnection` transport.
- [HTTP/3 server](/docs/cookbook/h3-server) — the server counterpart.
