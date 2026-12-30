---
sidebar_position: 8
title: Connection — HTTP/1.1 pipeline
description: Per-connection HTTP/1.1 keep-alive loop with chunked input decoding, phase deadlines, payload-size cap, drain-aware connection-close negotiation, and cancellation on every read.
status: partial
status_detail: "core-tests/net/weft/connection passes under the interpreter covering ConnectionConfig defaults/cloning and ConnError variants; end-to-end HTTP/1.1 serving and native AOT parity require separate validation."
---

# `core.net.weft.connection`

Per-connection HTTP/1.1 pipeline. One spawned task drives a single
`WeftTransport` stream (plain TCP, TLS-wrapped TCP, or a custom transport)
through the keep-alive loop while requests arrive, exiting when the client
closes, the listener drains, a deadline elapses, or the cancellation token
fires.

Source: `core/net/weft/connection.vr`.

## Quick start {#quick-start}

Create a per-connection HTTP/1.1 configuration using the standard limits and phase deadlines:

```verum
mount core.net.weft.connection.{ConnectionConfig};

fn main() {
    let mut cfg = ConnectionConfig.default();
    assert_eq(cfg.max_request_size, 1_048_576);
    assert_eq(cfg.header_deadline_ms, 5_000);
    cfg.header_deadline_ms = 2_500;
    assert_eq(cfg.header_deadline_ms, 2_500);
    print(f"weft connection config ok: header_deadline_ms={cfg.header_deadline_ms}\n");
}
```

## API summary {#api-summary}

| Symbol | Role | Key behaviour |
|---|---|---|
| `ConnectionConfig` | Per-connection limits & deadlines | `default()` sets 1 MiB max request, 16 KiB read buffer, keep-alive on, 5 s header / 30 s body / 60 s idle deadlines; `with_pool` and `with_arena_pool` opt into pooled slabs/arenas. |
| `serve_http1<T, S>(...)` | HTTP/1.1 keep-alive pipeline loop | Checks `CancellationToken` and listener `draining` flag on each turn, enforces phase deadlines, stamps `x-weft-submitted-at`, and invokes the `Handler`. |
| `ConnError` | Typed connection failure ADT | Distinguishes `Cancelled`, `ReadTimeout` (`408`), `TooLarge` (`413`), malformed wire syntax (`Parse`), and transport I/O errors; implements `Display`, `Debug`, `PartialEq`, `Eq`. |

## `ConnectionConfig`

```verum
public type ConnectionConfig is {
    public max_request_size: Int,           // default 1 MiB
    public read_buffer_capacity: Int,       // default 16 KiB
    public keep_alive: Bool,                // default true
    public header_deadline_ms: Int,         // default 5_000 (0 disables)
    public body_deadline_ms: Int,           // default 30_000 (0 disables)
    public idle_deadline_ms: Int,           // default 60_000 (0 disables)
    pool: Maybe<Shared<BufferPool>>,        // private; default Maybe.None
    arena_pool: Maybe<Shared<ArenaPool>>,   // private; default Maybe.None
};

implement ConnectionConfig {
    public fn default() -> ConnectionConfig {
        ConnectionConfig {
            max_request_size: 1 * 1024 * 1024,
            read_buffer_capacity: 16 * 1024,
            keep_alive: true,
            header_deadline_ms: 5_000,
            body_deadline_ms: 30_000,
            idle_deadline_ms: 60_000,
            pool: Maybe.None,
            arena_pool: Maybe.None,
        }
    }

    public fn with_pool(self, pool: Shared<BufferPool>) -> ConnectionConfig;
    public fn with_arena_pool(self, arena_pool: Shared<ArenaPool>) -> ConnectionConfig;
}
```

`ConnectionConfig` implements `Clone`. Application-level overrides flow
through `WeftApp.with_connection_config(cfg)` (`ListenerConfig.connection` is
private and `ListenerConfig.with_connection_config` is `public(in core.net.weft)`).
Opting into `with_pool` leases one `BufferHandle` slot per message and mirrors
incoming reads into that slab; opting into `with_arena_pool` leases a
per-request `ArenaLease` whose arena resets on drop.

## `serve_http1` — the pipeline entry point

```verum
public async fn serve_http1<T: WeftTransport, S: Handler>(
    mut stream: T,
    peer_addr: SocketAddr,
    app: &S,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    mut config: ConnectionConfig,
) -> Result<(), ConnError>;
```

The runner owns the handler for the duration of the connection. The
HTTP/1.1 loop borrows that handler across each request.

Behaviour:

1. **Token check** at the top of every loop iteration. If cancelled,
   return `Result.Err(ConnError.Cancelled)`.
2. **Drain check** — if the listener-level `draining` flag is set,
   keep-alive is disabled for the next message so the response is
   stamped `Connection: close` and the loop exits after writing it.
3. **Read request** — accumulate bytes via `read_until` with the active
   phase deadline (`header_deadline_ms` on the first request; `idle_deadline_ms`
   before the first byte of subsequent keep-alive requests, switching to
   `header_deadline_ms` on the first byte) and feed `HttpParser` to obtain
   `ParseProgress.Done { consumed, body_len, body_start }` or `ParseProgress.Error`
   (header parse errors return `ConnError.Parse(e)` directly without writing a
   `400` response). Exceeding `max_request_size` returns `413` (`ConnError.TooLarge`);
   a deadline expiry returns `408` (`ConnError.ReadTimeout`).
4. **Sojourn-time stamp** — record `x-weft-submitted-at` (ms) so
   the CoDel admission layer can compute queue-time downstream.
   Any client-supplied value is preserved as
   `x-weft-submitted-at-client` to detect injection attempts.
5. **Body read** — content-length or chunked under `body_deadline_ms`. Hard cap
   at `max_request_size`. Oversized bodies return `413` (`ConnError.TooLarge`),
   malformed chunks return `400` (`ConnError.Parse`), and body timeouts return
   `408` (`ConnError.ReadTimeout`).
6. **Dispatch** to `app.handle(request)` inside a `try ... recover` panic fence.
   Handler errors render through `IntoResponse`; a handler panic produces a
   generic `500 Internal Server Error` with `Connection: close` without echoing
   the panic payload.
7. **Stamp** `Connection: keep-alive` or `Connection: close` on the
   response based on HTTP version, request `Connection` header,
   server config, panic recovery, and drain state.
8. **Write response** — serialize the response frame into `List<Byte>` and send
   it via `stream.write_frame(out).await`. I/O errors return
   `Result.Err(ConnError.IoFailed(e))`.
9. **Loop or return** — the internal keep-alive decision either continues
   to the next request or exits cleanly with `Result.Ok(())`.

## `ConnError` — typed connection-loop errors

```verum
public type ConnError is
    | ClientClosed
    | Cancelled
    | IoFailed(IoError)                    // the typed error, not Text
    | Parse(core.net.http_parser.HttpParseError)
    | TooLarge
    | UnsupportedTransferEncoding(Text)
    | ReadTimeout                          // slowloris guard
    | HandlerError(WeftError);
```

`ConnError` implements `Display`, `Debug`, `PartialEq`, and `Eq`. These variants
never reach the client as wire bytes — they are internal classifications for
logging and metrics. The wire response was already written (or could not be
written) by the time the error surfaces.

## Sojourn-time stamping

The stamp is a millisecond timestamp captured when the connection begins reading the request. `CoDelLayer` (`core.net.weft.backpressure`) reads `x-weft-submitted-at` and computes `now - stamp` as the request's sojourn time. When the minimum sojourn observed over a sliding `interval_ms` window (default `100` ms) exceeds `target_ms` (default `5` ms), CoDel enters dropping mode and rejects excess requests with `WeftError.Overloaded`.

The stamp is also useful for tracing: the duration from accept to handler start gives queue depth without instrumenting intermediate layers.

## Chunked transfer encoding

Input chunked decoding goes through `ChunkedDecoder` from
`core.net.http_parser`. The decoder is fed accumulated buffer
slices and emits `ChunkProgress` variants:

- `ChunkOutput { consumed, data_start, data_len }` for each chunk's
  payload (the connection appends `data_len` bytes to the body
  output buffer);
- `ChunkEnd { consumed }` after the zero-length chunk and trailer terminator.
  The count includes the final blank line.
- `ChunkNeedMore` when more bytes are needed (the connection reads
  more from the stream and re-feeds);
- `ChunkErr(error)` on protocol violation — the connection writes
  a 400 response and returns `ConnError.Parse(error)`.

The hard cap on total decoded body size is `max_request_size`. A
malicious or buggy client cannot exhaust memory by streaming chunks
indefinitely.

Server-side responses use fixed-content-length framing; chunked response
streaming is unavailable.

## Keep-alive decision

```verum
fn decide_keep_alive(
    version: &Version,
    headers: &Headers,
    server_allows: Bool,
) -> Bool;
```

Rules:

- If the server config disables keep-alive or the listener is
  draining, return `false`.
- For HTTP/1.1: keep-alive **unless** the client sent
  `Connection: close`.
- For HTTP/1.0: keep-alive **only if** the client sent
  `Connection: keep-alive`.
- For other versions: no keep-alive (HTTP/2 / HTTP/3 use their own
  multiplexing; this path should not be reached).

Comparison is ASCII-fast `eq_ignore_case` on the borrowed value —
no fresh `Text` allocation per request.

## Cancellation propagation

Every header and body read uses `read_until` with the connection's
`CancellationToken` and active phase deadline. The flow:

1. `accept_loop` clones the listener-level token into the spawned
   task.
2. `serve_http1` checks `token.is_cancelled()` at the top of every loop iteration.
3. Inside `read_until`, each poll checks `token.throw_if_cancelled()` and the
   phase deadline before calling `poll_transport_read`.
4. The handler's `await` points can also observe the same token when
   propagated through `provide CancellationToken = ...`.

When shutdown is requested, every idle or reading connection observes
cancellation on its next poll or within `idle_deadline_ms` / `header_deadline_ms`,
while an active `write_frame` finishes transmitting its response unless the
transport fails or is half-closed.

## Known limitations

- Server-side responses use fixed `Content-Length` framing; chunked response streaming is not implemented in `serve_http1`.
- HTTP/1.1 request pipelining (multiple requests in flight simultaneously on one TCP stream) is not supported.
- HTTP protocol upgrades (such as WebSocket) are handled separately by `WsServer` rather than upgraded in place from `serve_http1`.

## Related documentation

- [Listener](./listener)
- [Transport](./transport)
- [TLS](../tls/)
