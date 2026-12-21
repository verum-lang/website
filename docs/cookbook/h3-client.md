---
title: HTTP/3 client
description: Configure HTTP/3 client settings, requests, and responses with `core.net.h3.client.H3Client` on top of the pure-Verum QUIC stack.
---

# HTTP/3 client

The HTTP/3 message and frame APIs operate on QUIC stream bytes. `H3Client`
resolves the peer address and queues the initial HTTP/3 control and QPACK
unidirectional streams in an in-memory `H3Connection`, while its QUIC network
transport send/receive hooks are not yet wired to exchange peer bytes. The
examples below cover configuring client options and settings, constructing
requests, and inspecting responses in memory.

## Configure a field-section limit

Advertise a 32 KiB limit on the uncompressed field sections the peer sends.
`H3Settings.defaults()` omits the setting (`field_section_limit()` returns
`Maybe.None`). Passing `0_u64` advertises a finite zero-byte limit; values above
`QUIC_VARINT_MAX` (`2⁶² − 1`) return `H3Error.SettingOutOfRange`.

```verum
mount core.net.h3.settings.H3Settings;
mount core.net.h3.error.H3Error;

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Pass the returned settings to `ClientOptions.default().with_settings(settings)`
before creating the client. `ClientOptions.default()` starts with an empty trust
store (`TrustStore.empty()`), ALPN `[b"h3"]`, `idle_timeout` of 30 seconds,
`connect_timeout` of 10 seconds, and `verify_hostname: true`; call
`ClientOptions.with_system_trust()` to load system trust anchors when available.

## Build a request

`H3Request.get(authority, path)` builds an HTTPS GET request. Use
`H3Request.post(authority, path, body)` for an owned `List<Byte>` body and chain
`with_header(name, value)` to add a `content-type` or other header field.
`to_field_list()` emits the four request pseudo-headers (`:method`, `:scheme`,
`:authority`, `:path`) first, followed by regular headers in insertion order.

```verum
mount core.net.h3.request.H3Request;

fn build_json_post(payload: List<Byte>) -> H3Request {
    H3Request.post("api.example.com", "/v1/items", payload)
        .with_header("content-type", "application/json")
}
```

On an `H3Client`, `send(&req).await` queues the request on the next client
bidirectional stream and pumps until a response arrives or `idle_timeout`
elapses. The convenience methods `get(path).await` and
`post(path, content_type, body).await` reuse the authority parsed from the
connection URL.

## Read a response

Read the public fields of `H3Response` directly: `status` is a `UInt16`, `body`
is an owned `List<Byte>`, and `headers` and `trailers` are lists of
`QpackHeaderField` values (`name` and `value` text). Iterate in list order when
repeated field names matter. An empty `trailers` list represents a response
with no trailing field section.

```verum
mount core.net.h3.request.H3Response;

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

When constructing a response, use `H3Response.ok(body)` for status `200_u16` or
`H3Response.status(code)` for an explicit status code. Append headers with
`with_header(name, value)`. You can set `body` and `trailers` before passing the
response to `H3Connection.send_response`. See the
[HTTP/3 module overview](/docs/stdlib/net/http3/).

## Transport and resumption

`H3Client.connect(url_text, opts).await` parses an `https` URL (returning
`H3ClientError.UnsupportedScheme` for any other scheme), resolves the peer
address via `core.net.dns.resolve_async` (or parses a bracketed IPv6 literal
directly), and creates an in-memory `H3Connection.new_client(opts.settings)`.
Inspect the resolved state with `authority()`, `peer_addr()`, and
`selected_alpn()`.

`H3Client.connect_resumed(url_text, opts, session, early_data).await` first
checks `early_data.len()` against `session.early_data_limit()`, returning
`H3ClientError.EarlyDataTooLarge` on overflow before delegating to
`H3Client.connect`. Sending requests, receiving peer responses, and confirming
early-data acceptance require an attached QUIC stream transport; without one,
`send`, `get`, and `post` wait until `opts.idle_timeout` and return
`H3ClientError.Timeout`. A field-section limit controls HTTP/3 header sizing
independently of the ticket's early-data limit.

## Errors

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

`H3Layer(_)` wraps the RFC 9114 §8.1 error model — see the
[HTTP/3 error catalogue](/docs/stdlib/net/http3/).

## See also

- [HTTP/3 frames](/docs/stdlib/net/http3/frames) — the wire layer
  `H3Client` emits.
- [QPACK](/docs/stdlib/net/http3/qpack) — how request headers compress.
- [`core.net.quic.api.QuicClient`](/docs/cookbook/quic-client) — the
  transport under the hood.
