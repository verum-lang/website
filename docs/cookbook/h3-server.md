---
title: HTTP/3 server
description: Bind a UDP endpoint and serve requests with a callback or an asynchronous HTTP/3 handler.
---

# HTTP/3 server

## Bind a UDP endpoint

Supply a certificate chain and an owning signer to `ServerOptions.from_cert`.
Binding opens the socket. The following function asks the operating system
for an available local port and releases it before returning.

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

## Serve a request

Pass a callback to `run` to handle complete requests. Each response returns on its request stream. This callback transfers the request body into a response with status `200`.

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
}
```

After binding, call `server.run(echo).await` on the mutable server. Two concurrent POST requests containing `left` and `right` receive those same bytes on their respective streams.

For asynchronous work, implement `H3Handler.serve(&self, request: H3Request)` and pass an owning `Heap<dyn H3Handler>` to `run_with`. The server shares the handler across request tasks. Each task owns its request and the nursery joins the tasks before their responses are queued for transmission.

## Router pattern

For non-trivial routing, compose on top of `core.net.weft.router`:

```verum
mount core.net.weft.router.{Router};

let router = Router.new()
    .get(f"/health",    handle_health)
    .get(f"/users/:id", handle_user_get)
    .post(f"/users",    handle_user_post)
    .fallback(handle_404);

server.run(|req| router.dispatch(req)).await?;
```

:::caution{title="No middleware layer, and no CORS or rate-limit module"}

`Router` is real and rich — `new` / `get` / `post` / `put` / `patch` /
`delete` / `route` / `nest` / `fallback` / `dispatch` / `match_request`
/ `handle`. What it does not have is `middleware`, and there is no
`weft.cors` and no `weft.rate_limit` module in `core/net/weft` for one
to take. `permissive()` and `token_bucket(...)` do not exist anywhere.

`router.handler()` is also absent — `dispatch` is the entry point, and
`nest` plus `fallback` are how composition is expressed today. Wrap
cross-cutting concerns in your own handler, or in a `nest`ed sub-router.

`H3Response` is `ok` / `status` / `with_header` / `to_field_list`;
there is no `.text(...)` body builder, so a handler assembles the body
itself.

:::

## Streaming responses

:::warning{title="Every builder below is one of the four that do not exist"}

Same measurement as the warning under **Minimum viable
server** above, re-checked:
`H3Response` has `ok(body)`, `status(code)`, `with_header(name, value)`
and `to_field_list()`. The examples from here to the end of the page
chain `.streaming(…)`, `.html(…)`, `.bytes(…)`, `.text(…)` and
`.header(…)` — none of which is declared on `H3Response`.

`.header` is the sharpest of them: it IS real, on `Request` and
`Response` in `core/net/http.vr`, just not on this type. A name existing
somewhere is not the same as existing here, which is why the page-level
warning is repeated rather than assumed to carry this far down.

These sections describe an interface the library does not have yet; read
them as intent, not as instructions.

:::

For chunked bodies — server-sent events, large downloads — use the
async writer form:

```verum
// INTENT, not instructions — `.header` and `.streaming` are not declared
// on `H3Response`; see the warning above. What compiles today is
// `H3Response.ok(body)` / `.status(code)` / `.with_header(n, v)`.
server.run(|req: H3Request| async move {
    if req.path() == f"/stream" {
        // NOT SHIPPED. `H3Response` has four methods — `ok`, `status`,
        // `with_header`, `to_field_list` — and no `.streaming(…)`. A
        // response body is a `List<Byte>` handed to `ok` up front, so
        // there is no writer to hand a closure. The block below is the
        // shape a streaming surface WOULD take; it does not compile.
        H3Response.ok(List.new())
            .with_header(f"content-type", f"text/event-stream")
            .streaming(|mut writer| async move {
                let mut i: Int = 0;
                while i < 100 {
                    writer.write_all(f"data: tick {i}\n\n".as_bytes()).await?;
                    Delay(Duration.from_secs(1)).await;
                    i = i + 1;
                }
                writer.finish().await
            })
    } else {
        H3Response.status(404_u16)
    }
}).await?;
```

## Server push (RFC 9114 §4.6)

The push_emitter manages the client's `MAX_PUSH_ID` budget + tracks
outstanding promises:

```verum
// INTENT, not instructions — the `req.try_push` / `req.emit_pushed`
// pair below does not exist, and neither do `.header` / `.text` /
// `.html` / `.bytes` on `H3Response`. The real push surface is named in
// the comment inside.
mount core.net.h3.push.{PushEmitter};

server.run(|mut req: H3Request| async move {
    if req.path() == f"/" {
        // Promise a related asset the client is likely to fetch.
        // `req.try_push` / `req.emit_pushed` do not exist. Server push
        // goes through `core.net.h3.push.PushEmitter` — `reserve`,
        // `grant`, `is_cancelled`, `mark_cancelled`,
        // `mark_client_goneaway` — and `reserve(encoded_headers)`
        // answers `Result<PushReservation, PushError>`. The headers go
        // in ENCODED, so you build the field list first.
        if let Some(push_id) = req.try_push(&f"/style.css").await {
            req.emit_pushed(push_id,
                H3Response.ok(f"body {{ font-family: sans-serif; }}"
                                  .as_bytes().to_list())
                    .with_header(f"content-type", f"text/css")).await?;
        }
        H3Response.ok(load_index_html().as_bytes().to_list())
    } else {
        // Serve directly.
        H3Response.ok(fs.read("/var/www" + req.path()).await?)
    }
}).await?;
```

If the client sent `MAX_PUSH_ID = 0` (push disabled), `try_push`
returns `None` and the server proceeds without pushing.

## Stop the listener

A task can own the server and await `run` or `run_with`. Cancelling the enclosing nursery drops the task and its listener, releasing the UDP port for another bind. An idle, owned server can be closed explicitly with `server.close().await`.

## Observability

```verum
let stats = server.stats();
print(f"active_conns={stats.active_connections} requests_handled={stats.requests_total}");
```

Full Prometheus exposition via `core.net.h3.stats_prometheus.expose`
— aggregates QUIC transport stats + H3 request counters + QPACK
table hit/miss rates.

## See also

- [HTTP/3 frames](/docs/stdlib/net/http3/frames) — what the server emits.
- [Server push](/docs/stdlib/net/http3/server-push) — push_id lifecycle.
- [QUIC server](/docs/cookbook/quic-server) — the transport layer
  below.
- [`core.net.weft`](/docs/stdlib/net/weft/overview) — middleware
  stack.
