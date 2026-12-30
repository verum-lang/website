---
sidebar_position: 5
title: Listener — accept loop, two-phase shutdown, SO_REUSEPORT
description: TCP listener with shared accept loop, ConnectionRunner protocol for plain HTTP/1.1 and TLS variants, graceful drain plus hard-stop, per-connection task isolation, concurrency budget enforcement.
status: partial
status_detail: "core-tests/net/weft/listener passes under the interpreter covering ListenerConfig builders, ConnectionLimiter RAII drop release, and PerIpLimiter caps; full native socket serving and graceful shutdown require separate validation."
---

# `core.net.weft.listener`

The listener owns the bind / accept lifecycle. Per-connection
behaviour is pluggable through the `ConnectionRunner` protocol, so
one and the same accept loop drives plain TCP (`Server<H>.serve()`),
TLS-terminating (`Server<H>.serve_tls(tls)` via `TlsHttp1Runner<H>`),
and prior-knowledge HTTP/2 cleartext (`Server<H>.serve_h2c(limits)` via
`Http2cRunner<H>`) variants without duplicated code.

Source: `core/net/weft/listener.vr`.

## Quick start {#quick-start}

Configure a `ListenerConfig` with graceful drain timing, `SO_REUSEPORT`, and per-IP concurrency limits:

```verum
mount core.net.weft.listener.{ListenerConfig};

fn main() {
    let cfg = ListenerConfig.default()
        .with_drain_grace_ms(15_000)
        .with_reuseport(true)
        .with_per_ip_max(50);
    assert_eq(cfg.max_connections(), 10_000);
    print(f"weft listener ok: max_conn={cfg.max_connections()}\n");
}
```

## API summary {#api-summary}

| Symbol | Role | Key behaviour |
|---|---|---|
| `ListenerConfig` | Accept-loop & drain configuration | `default()` sets 10,000 max connections, 30 s drain grace, 100 per-IP cap; builders `with_drain_grace_ms`, `with_reuseport`, `with_per_ip_max`, `with_io_uring_strategy`. |
| `ConnectionRunner` | Pluggable per-connection protocol | `run(&self, stream, peer)` drives accepted connections; `refuse_overloaded(&self, stream)` rejects connections when budgets are exhausted. |
| `PlainHttp1Runner<H>` / `TlsHttp1Runner<H>` / `Http2cRunner<H>` | Built-in protocol runners | Plain HTTP/1.1 (spawns a 1 s-bounded `503` writer on overload), TLS-terminating HTTP/1.1, and prior-knowledge h2c scaffold (currently returns `501 Not Implemented`). |
| `ConnectionLimiter` / `affine ConnectionTicket` / `PerIpLimiter` | Concurrency budget primitives | Global and per-IP active-connection counters with RAII release on drop. |

:::caution{title="Listener and shutdown coverage"}

Focused interpreter and native controls preserve the stored values through
`Shared<AtomicBool>` and `Shared<AtomicInt>`. These atomic checks do not
establish a complete listener, cancellation or shutdown lifecycle.

Interpreter HTTP controls cover binary responses, header deadlines and
cancellation before reading. Mutex guard lifetime remains incomplete, and
native cancellation propagation and end-to-end serving require separate
validation. Treat the APIs below as contracts subject to those limits; see
[async backend coverage](/docs/stdlib/async#backend-coverage) and
[guard lifetime](/docs/language/async-concurrency#mutex-rwlock).
:::

## `ListenerConfig`

`ListenerConfig.default()` uses a 10,000-connection limit, default HTTP/1
connection settings, a 30-second drain grace period and a per-IP limit of
100. `max_connections()` reads the configured connection limit.

On a `WeftApp`, `with_max_connections(n)`, `with_connection_config(cfg)`, and
`with_listener_config(cfg)` configure connection budgets and per-connection
settings (`listener_config()` borrows the resulting configuration). On
`ListenerConfig`, `with_drain_grace_ms`, `with_reuseport`, `with_per_ip_max`,
and `with_io_uring_strategy` configure graceful shutdown, port sharing,
per-peer limits, and Linux accept strategy selection.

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

Two HTTP/1.1 implementors ship in the standard library:

- `PlainHttp1Runner<H>` — plaintext HTTP/1.1, refuses overload with
  a minimal `503 Service Unavailable`.
- `TlsHttp1Runner<H>` — wraps the stream in TLS before HTTP/1.1,
  silently drops overload sockets (cannot speak plaintext).

Plus `Http2cRunner<H>` for prior-knowledge HTTP/2 cleartext connections (reads
the 24-byte HTTP/2 client preface directly; currently a scaffold replying `501
Not Implemented` without dispatching `app`).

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

`PlainHttp1Runner<H>` implements `ConnectionRunner`, `Clone`, and (for
`H: Send + Sync`) `Send` and `Sync`. `run` calls `serve_http1` from
`core.net.weft.connection`. `refuse_overloaded` spawns a detached task with a
1,000 ms timeout to write a fixed `503 Service Unavailable` response without
stalling new accepts.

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

    /// Graceful drain: stop accepting new connections and signal
    /// keep-alive connections to stamp `Connection: close` next.
    public fn begin_drain(&self)

    /// Full shutdown: drain plus token cancel. Running handlers
    /// see cancellation on their next await point.
    public fn shutdown(&self)

    /// Run plain HTTP/1.1 until the token fires or the listener drains.
    public async fn serve(self) -> Result<(), Text>

    /// Run TLS-terminating HTTP/1.1 using `TlsHttp1Runner<H>`.
    public async fn serve_tls(self, tls: TlsConfig) -> Result<(), Text>

    /// Run prior-knowledge HTTP/2 cleartext using `Http2cRunner<H>`.
    public async fn serve_h2c(self, limits: Http2Limits) -> Result<(), Text>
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

Stage 1 — `begin_drain()`:

- `draining` flag flips to `true`.
- Accept loop checks the flag at the top of each iteration and breaks.
- Existing keep-alive connections detect the flag on their next
  HTTP/1.1 message and stamp `Connection: close` on the response,
  so the client cleanly disconnects after one more roundtrip.

Stage 2 — `shutdown()`:

- Calls `begin_drain()`.
- Cancels the cancellation token.
- Already-running connection tasks observe cancellation on their next
  cancellation-aware `.await` point via the cloned listener token.
- After polling for up to `drain_grace_ms` (50 ms intervals), `accept_loop`
  returns `Result.Ok(())` even if detached connection tasks have not yet exited.

The two phases give operators a choice: a soft drain (no new
connections, finish available) versus a hard stop (cancel everything
with grace).

## `SO_REUSEPORT` blue/green handoff

When configured with `.with_reuseport(true)` (`ListenerConfig.reuseport` is
private), `ListenerConfig.bind_listener` binds through `TcpListener.bind_reuseport`,
allowing multiple processes to bind the same port. Pattern:

1. New process starts with `reuseport: true`. Both old and new
   processes accept simultaneously.
2. New process announces ready, old process begins drain.
3. After old process drains all available, it exits.
4. New process now owns the port.

Zero connections dropped, no listener gap.

For QUIC / UDP, the analogous pattern uses an eBPF connection-ID
router so existing QUIC connections continue to land on the old
process while new ones go to the new process. This eBPF connection-ID
routing support for QUIC is not yet implemented.

## Cancellation propagation

A connection's lifetime is bounded by:

- the listener-level cancellation token (`shutdown()`),
- the per-connection `ConnectionConfig.idle_deadline_ms` enforced by `read_until` inside `serve_http1`,
- per-request `TimeoutLayer.ms(N)`,
- protocol-level errors (RST, GOAWAY).

The listener's token is cloned into every spawned connection task.
When the listener-level token is cancelled, every available
connection sees it on its next `.await` — `read_cancellable`,
`write_cancellable`, channel receives, timer waits — all check the
token. These are the intended propagation boundaries; full native
shutdown and cleanup correctness remain subject to the coverage limits above.

## Known limitations

- Focused atomic and interpreter HTTP controls do not establish full native serving or shutdown correctness (see caution above).
- `io_uring` multi-shot accept, registered fixed buffers, and zero-copy send require additional kernel intrinsics on Linux.
- eBPF connection-ID routing for zero-drop blue/green UDP/QUIC restarts is not implemented.

## Related documentation

- [Service / Layer / ServiceBuilder](./service)
- [Connection — HTTP/1.1 pipeline](./connection)
- [WeftApp](./overview)
