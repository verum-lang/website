---
title: HTTP/3 client
description: Issue HTTP/3 requests with `core.net.h3.client.H3Client` on top of the pure-Verum QUIC stack.
---

# HTTP/3 client

The HTTP/3 message and frame APIs operate on QUIC stream bytes. The
high-level client currently resolves the peer and queues its control streams,
but its transport does not exchange application bytes. The examples below
cover configuring the connection and working with response data in memory.

## Configure a field-section limit

Advertise a 32 KiB limit on the uncompressed field sections the peer sends.
The default omits the setting. A value of zero is a finite limit.

```verum
mount core.net.h3.settings.H3Settings;
mount core.net.h3.error.H3Error;

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Pass the returned settings to `ClientOptions.default().with_settings(settings)`
before creating the client.

## Build a request

`H3Request.get(authority, path)` builds a GET. Use
`H3Request.post(authority, path, body)` for an owned byte body and chain
`with_header(name, value)` to supply a content type or other field.
`to_field_list()` emits the request pseudo-headers first. Regular headers
follow in the order you added them. Pass the request to `client.send(&req)`.
The client's `get(path)` and `post(path, content_type, body)` helpers use
the authority from the connection URL.

## Read a response

Read the fields directly. `status` is a `UInt16`, and `body` is an owned
`List<Byte>`. The `headers` and `trailers` lists contain
`QpackHeaderField` values with `name` and `value` text. Iterate in list order
when repeated names matter. An empty trailers list represents a response
with no trailing field section.

```verum
mount core.net.h3.request.H3Response;

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

When constructing a response, use `H3Response.ok(body)` for status 200 or
`H3Response.status(code)` to choose a status explicitly. Append headers
with `with_header(name, value)`. You can assign the body and append trailers
before passing the response to `H3Connection.send_response`.
[HTTP/3 response example](/docs/stdlib/net/http3/)

## Transport and resumption

`H3Client.connect` parses an HTTPS URL and resolves the peer address.
`connect_resumed` also checks the early-data length against the TLS session
ticket. Both constructors build an in-memory HTTP/3 connection. Sending
requests, receiving responses, and confirming early-data acceptance with a
peer require a QUIC stream transport. A field-section limit controls HTTP/3
header sizing independently of the ticket's early-data limit.

## Errors

```verum
public type H3ClientError is
    | UrlParse(UrlError)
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

`H3Layer(_)` wraps the RFC 9114 §8.1 error codes — see
[`h3_error_variants`](/docs/stdlib/net/http3/).

## See also

- [HTTP/3 frames](/docs/stdlib/net/http3/frames) — the wire layer
  `H3Client` emits.
- [QPACK](/docs/stdlib/net/http3/qpack) — how request headers compress.
- [`core.net.quic.api.QuicClient`](/docs/cookbook/quic-client) — the
  transport under the hood.
