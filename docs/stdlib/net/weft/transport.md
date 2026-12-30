---
sidebar_position: 9
title: Transport — byte-duplex protocol
description: WeftTransport — abstract byte-duplex protocol over List<Byte> with cancellation-aware reads, phase deadlines, and concrete TcpStream implementation.
status: partial
status_detail: "core-tests/net/weft/transport passes under the interpreter covering read_deadline, read_deadline_elapsed boundary semantics, and WeftReadError formatting; live socket WeftTransport I/O and native AOT parity require separate validation."
---

# `core.net.weft.transport`

Plumbing that lets the HTTP/1.1 connection pipeline work uniformly
over plain TCP, TLS-wrapped TCP, and other byte-duplex carriers.

Source: `core/net/weft/transport.vr`.

## Quick start {#quick-start}

Compute an optional phase deadline with `read_deadline` and check whether it has elapsed against `Instant.now()`:

```verum
mount core.net.weft.transport.{read_deadline, read_deadline_elapsed};
mount core.time.instant.{Instant};

fn main() {
    let no_deadline = read_deadline(0);
    assert(no_deadline.is_none());
    let deadline = read_deadline(5_000);
    assert(deadline.is_some());
    assert(!read_deadline_elapsed(deadline, Instant.now()));
    print("weft transport deadline ok\n");
}
```

## `WeftTransport` — the byte-duplex protocol

```verum
public type WeftTransport is protocol {
    /// Peer address for logging, tracing, and access lists.
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// Perform one nonblocking read attempt. Pending leaves `buf`
    /// unchanged and requests another poll so cancellation and deadlines
    /// remain observable between attempts.
    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>>;

    /// Cancellable read. Outer Result is the cancellation channel;
    /// inner Result is the normal read outcome. The connection
    /// pipeline drives this so the listener's shutdown token can
    /// reach available reads in bounded time.
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// Perform one write attempt and report the number of bytes accepted.
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// Take ownership of a frame and return success once every byte was written.
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// Half-close write direction. No-op permitted for transports
    /// without a meaningful shutdown (vsock loopback, in-memory mocks).
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

Implementors **must** be cancellation-aware on `read_cancellable` —
this is what lets the listener's shutdown token reach available
reads in bounded time.

`write_async` and `write_frame` **may** ignore cancellation — responses should
finish writing once started. The hard-stop phase of graceful shutdown is the
safety valve for stuck writes.

## Phase deadlines and `WeftReadFuture`

Alongside `WeftTransport`, `core.net.weft.transport` provides explicit
deadline-aware, cancellable polling primitives:

```verum
// Implements `Display` and `Debug`.
public type WeftReadError is
    | Io(IoError)
    | Cancelled(CancellationError)
    | TimedOut;

public fn read_deadline(ms: Int) -> Maybe<Instant>;
public fn read_deadline_elapsed(deadline: Maybe<Instant>, now: Instant) -> Bool;

// All four fields are private; construct via `read_until(...)`.
// Implements `Future<Output = Result<Int, WeftReadError>>`.
public type WeftReadFuture<T: WeftTransport> is {
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
    deadline: Maybe<Instant>,
};

public fn read_until<T: WeftTransport>(
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
    deadline: Maybe<Instant>,
) -> WeftReadFuture<T>;

public async fn transport_read_cancellable<T: WeftTransport>(
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
) -> Result<Result<Int, IoError>, CancellationError>;
```

`read_deadline(ms)` converts a positive millisecond budget into an absolute
monotonic `Instant` (`0` or negative values return `Maybe.None`, disabling the
budget). Constructing `WeftReadFuture` via `read_until` performs no I/O. On
each `poll`, it checks `token.throw_if_cancelled()` first, then
`read_deadline_elapsed(deadline, Instant.now())`, and only then invokes
`poll_transport_read` — so cancellation takes precedence if it coincides with
readiness or deadline expiry. `transport_read_cancellable` adapts `read_until`
with `Maybe.None` to the nested `Result<Result<Int, IoError>, CancellationError>`
shape.

## `TcpStream` implementation {#blanket-impl-for-tcpstream}

```verum
mount core.net.tcp.{TcpStream, Shutdown};

implement WeftTransport for TcpStream {
    fn peer_addr(&self) -> Result<SocketAddr, IoError> {
        self.peer_addr()
    }

    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>> {
        self.poll_read(cx, buf)
    }

    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError> {
        transport_read_cancellable(self, buf, token).await
    }

    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError> {
        self.write_async(buf).await
    }

    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError> {
        self.write_all_bytes(bytes.as_slice()).await
    }

    async fn shutdown_write(&mut self) -> Result<(), IoError> {
        self.shutdown(Shutdown.Write)
    }
}
```

Defining the protocol separately from `core.net.tcp` lets `TcpStream` adopt
`WeftTransport` via a concrete implementation while giving TLS adapters and
custom transports a single binding point.

## Other implementors

| Type | Module | Notes |
|---|---|---|
| `TcpStream` | `core.net.tcp` | Concrete impl in `core.net.weft.transport`. |
| `TlsTransport` | `core.net.weft.tls` | Exposes an established `TlsStream` to HTTP and WebSocket runners. |
| Custom / mock transports | User or test code | Any type implementing `WeftTransport` (such as an in-memory pipe for tests) works with `serve_http1` and `WsSession`. |

Unix-domain socket (`UnixStream`), vsock, and QUIC bidirectional-stream
implementations of `WeftTransport` are not included in `core.net.weft`.

## Byte-typed buffers

`WeftTransport` passes `List<Byte>` end-to-end across `poll_transport_read`,
`read_cancellable`, `write_async`, and `write_frame`, matching `AsyncRead` and
`AsyncWrite` directly with zero per-await element conversion.

## Cancellation contract

In `read_cancellable`, the outer `Result<_, CancellationError>` carries
cancellation: when the token fires, `WeftReadFuture.poll` returns
`Poll.Ready(Result.Err(WeftReadError.Cancelled(reason)))` and
`transport_read_cancellable` maps that to `Result.Err(reason)`. The inner `Result<Int, IoError>` carries the normal
read outcome: bytes read or an I/O error, with `0` indicating EOF / clean
close.

Between pending polls, `WeftReadFuture` wakes the caller's `Waker` so
cancellation and phase deadlines remain observable under cooperative polling
even if a transport readiness event does not arrive; this cooperative re-poll
is not a parked reactor wakeup and does not guarantee a particular wakeup
latency.

`write_async` and `write_frame` do not expose an outer cancellation channel —
once the runtime hands a buffer to the kernel, retracting it is racy. When a
write must be interrupted during hard shutdown, the listener calls
`shutdown_write` to half-close the socket so subsequent writes fail and the
connection task can exit.

## Known limitations

- Built-in `WeftTransport` adapters for Unix-domain sockets, vsock, and QUIC bidirectional streams are not included in `core.net.weft`.
- `WeftReadFuture` relies on cooperative re-polling rather than parked reactor wakeups when checking deadlines and cancellation between pending reads.

## Related documentation

- [Connection — HTTP/1.1 pipeline](./connection)
- [TLS](../tls/)
- [Listener](./listener)
