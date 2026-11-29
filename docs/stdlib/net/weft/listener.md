---
sidebar_position: 5
title: Listener — accept loop, two-phase shutdown, SO_REUSEPORT
description: TCP listener with shared accept loop, ConnectionRunner protocol for plain HTTP/1.1 and TLS variants, graceful drain plus hard-stop, per-connection task isolation, concurrency budget enforcement.
---

# `core.net.weft.listener`

The listener owns the bind / accept lifecycle. Per-connection
behaviour is pluggable through the `ConnectionRunner` protocol, so
one and the same accept loop drives plain TCP (`Server<H>`),
TLS-terminating (`TlsServer<H>`), and HTTP/2 cleartext upgrade
(`Http2cRunner`) variants without duplicated code.

Source: `core/net/weft/listener.vr`.

:::caution Listener and shutdown coverage

Focused interpreter and native controls preserve the stored values through
`Shared<AtomicBool>` and `Shared<AtomicInt>`. These atomic checks do not
establish a complete listener, cancellation or shutdown lifecycle.

Interpreter HTTP controls cover binary responses, header deadlines and
cancellation before reading. Mutex guard lifetime remains incomplete, and
native cancellation propagation and end-to-end serving require separate
validation. Treat the APIs below as contracts subject to those limits; see
[async backend coverage](/docs/stdlib/async#backend-coverage) and
[guard lifetime](/docs/language/async-concurrency#mutex--rwlock).
:::

## `ListenerConfig`

```verum
public type ListenerConfig is {
    /// Soft cap on available connections. Sockets accepted while
    /// at the cap are refused via the runner's overload hook.
    max_concurrent_connections: Int,

    /// Per-connection config handed to `serve_http1`.
    connection: ConnectionConfig,

    /// Maximum milliseconds shutdown() will wait for available
    /// connections to finish before forcibly dropping them.
    /// 30s matches the Kubernetes default.
    drain_grace_ms: Int,

    /// Bind with SO_REUSEPORT — enables seamless blue/green handoff
    /// at the OS level.
    reuseport: Bool,
};
```

Sensible defaults:

```verum
ListenerConfig {
    max_concurrent_connections: 10_000,
    connection: ConnectionConfig.default(),
    drain_grace_ms: 30_000,
    reuseport: false,
}
```

Builder helpers:

```verum
public fn with_drain_grace_ms(self, ms: Int) -> ListenerConfig
public fn with_reuseport(self, enabled: Bool) -> ListenerConfig
```

## `ConnectionRunner` — pluggable per-connection strategy

```verum
public type ConnectionRunner is protocol {
    /// Drive one accepted connection to completion. Owns the stream.
    async fn run(&self, stream: TcpStream, peer: SocketAddr);

    /// Refuse a connection because the listener-level budget is
    /// exhausted. Invoked synchronously inside the accept loop;
    /// runs on the accept task, not a spawned one.
    async fn refuse_overloaded(&self, stream: TcpStream);
};
```

Implementors decide:

- whether to wrap the socket in TLS or any other transport,
- which protocol to speak (HTTP/1.1, HTTP/2 via ALPN, WebSocket),
- what to say to a client refused for overload.

Two phase-3 implementors ship in stdlib:

- `PlainHttp1Runner<H>` — plaintext HTTP/1.1, refuses overload with
  a minimal `503 Service Unavailable`.
- `TlsHttp1Runner<H>` — wraps the stream in TLS before HTTP/1.1,
  silently drops overload sockets (cannot speak plaintext).

Plus `Http2cRunner` for HTTP/2 cleartext upgrade.

### `PlainHttp1Runner<H>`

```verum
public type PlainHttp1Runner<H> is {
    app: Shared<H>,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    connection_cfg: ConnectionConfig,
};

implement<H: Handler + Send + Sync + 'static> PlainHttp1Runner<H> {
    public fn new(
        app: Shared<H>,
        token: CancellationToken,
        draining: Shared<AtomicBool>,
        connection_cfg: ConnectionConfig,
    ) -> PlainHttp1Runner<H>;
}
```

`run` calls `serve_http1` from `core.net.weft.connection`.
`refuse_overloaded` writes a fixed 503 response then drops.

## `accept_loop` — shared core for every Weft server variant

```verum
public async fn accept_loop<R: ConnectionRunner + Clone + Send + Sync + 'static>(
    listener: TcpListener,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    runner: R,
) -> Result<(), Text>;
```

Generic over the runner — zero-cost polymorphism via
monomorphisation, no boxed protocol objects on the hot path. The loop:

1. Checks the cancellation token; breaks if cancelled.
2. Checks the `draining` flag; breaks if draining was requested.
3. Calls `listener.accept_cancellable(&token)`. On error other than
   cancellation (`EMFILE` etc.) sleeps 10 ms before retrying.
4. On success, the accept loop looks up the peer in its own map and
   acquires a per-peer slot, then a global connection slot. A refused
   connection goes to `runner.refuse_overloaded`.
5. The connection task receives its ticket and a runner that shares the
   handler. Dropping the ticket releases the counters. The peer map
   stays in the accept loop.

After the loop exits, drains: waits for available connections to
complete up to `drain_grace_ms` (poll-based, 50 ms tick).

## `Server<H>` — plain TCP HTTP/1.1 server

```verum
public type Server<H> is {
    listener: TcpListener,
    app: Shared<H>,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
};

implement<H: Handler + Send + Sync + 'static> Server<H> {
    /// Bind a TCP listener and wrap it with the given handler.
    /// Honours config.reuseport.
    public fn bind(addr: Text, app: H, config: ListenerConfig)
        -> Result<Server<H>, Text>

    public fn local_addr(&self) -> Result<SocketAddr, Text>
    public fn shutdown_token(&self) -> CancellationToken
    public fn drain_handle(&self) -> Shared<AtomicBool>

    /// Phase-1 shutdown: stop accepting new connections, signal
    /// keep-alive connections to stamp `Connection: close` next.
    public fn begin_drain(&self)

    /// Full shutdown: drain plus token cancel. Running handlers
    /// see cancellation on their next await point.
    public fn shutdown(&self)

    /// Run until the token fires or the listener drains.
    public async fn serve(self) -> Result<(), Text>
}
```

## WebSocket connections

`WsServer.bind(addr, handler, listener_cfg, ws_cfg)` takes ownership of one
handler. Each accepted connection passes its own `WsSession` to that
handler's `on_connect` method. A counter stored in the handler therefore
observes every session served by that server. The handler type must implement
`WsHandler`, `Send` and `Sync` and satisfy `'static`. It can hold state
that has no `Clone` implementation.

## Two-phase shutdown

Phase 1 — `begin_drain()`:

- `draining` flag flips to `true`.
- Accept loop checks the flag at the top of each iteration and breaks.
- Existing keep-alive connections detect the flag on their next
  HTTP/1.1 message and stamp `Connection: close` on the response,
  so the client cleanly disconnects after one more roundtrip.

Phase 2 — `shutdown()`:

- Calls `begin_drain()`.
- Cancels the cancellation token.
- Already-running handlers see cancellation at their next `.await`
  point, propagated through the connection's nursery cancellation
  tree.
- After `drain_grace_ms` of waiting, any still-running tasks are
  dropped (their nursery captures and logs a `nursery.leaked_tasks`
  metric).

The two phases give operators a choice: a soft drain (no new
connections, finish available) versus a hard stop (cancel everything
with grace).

## `SO_REUSEPORT` blue/green handoff

When `reuseport: true`, the bind goes through `bind_reuseport`,
allowing multiple processes to bind the same port. Pattern:

1. New process starts with `reuseport: true`. Both old and new
   processes accept simultaneously.
2. New process announces ready, old process begins drain.
3. After old process drains all available, it exits.
4. New process now owns the port.

Zero connections dropped, no listener gap.

For QUIC / UDP, the analogous pattern uses an eBPF connection-ID
router so existing QUIC connections continue to land on the old
process while new ones go to the new process. This piece is a
follow-up on the QUIC server.

## Cancellation propagation

A connection's lifetime is bounded by:

- the listener-level cancellation token (`shutdown()`),
- the per-connection `idle_timeout` enforced by the connection's
  own nursery,
- per-request `TimeoutLayer.ms(N)`,
- protocol-level errors (RST, GOAWAY).

The listener's token is cloned into every spawned connection task.
When the listener-level token is cancelled, every available
connection sees it on its next `.await` — `read_cancellable`,
`write_cancellable`, channel receives, timer waits — all check the
token. These are the intended propagation boundaries; full native
shutdown and cleanup correctness remain subject to the coverage limits above.

## Status

- **Implementation surface**: accept loop, drain and `SO_REUSEPORT` bind.
- **Conformance**: the `graceful_shutdown` and `slow_loris_pool_exhaustion`
  suites contain the lifecycle controls. The focused atomic and HTTP checks
  above do not establish full native serving or shutdown correctness.
- **Out of scope for current release**: io_uring multi-shot accept,
  registered buffers and zero-copy send require additional kernel intrinsics.

## Related documentation

- [Service / Layer / ServiceBuilder](./service)
- [Connection — HTTP/1.1 pipeline](./connection)
- [WeftApp](./overview)
