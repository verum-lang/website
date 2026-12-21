---
title: TCP echo server
description: A complete blocking echo server and client, byte-stream framing, partial I/O, and socket errors.
---

# TCP echo server

TCP transports an ordered stream of bytes. One write can arrive in several
reads, and several writes can arrive in one read. An application protocol must
specify its own message boundaries.

The programs below use blocking sockets and handle one connection. They are a
starting point for understanding transport behavior. Concurrent admission,
request deadlines, cancellation, and draining require additional server logic;
see [Weft's listener](/docs/stdlib/net/weft/listener).

For an asynchronous listener, `accept_async().await` waits for one connection.
Use `accept_future()` when an executor or a `select` arm needs to poll the
accept explicitly. An empty listener returns `Pending`. Dropping the pending
future leaves the listener open and queued connections available to later
accepts. After `Ready`, create a new future for the next connection — polling a
completed `TcpAcceptFut` again panics. For cancel-aware accepts, use
`accept_cancellable(&token)`.

## Server

Save this complete program in a cog's `src/main.vr` and run
`verum run --tier interpret`. It binds the loopback interface, accepts one client,
echoes each received chunk, and exits when the client closes its write side.

```verum
mount core.net.tcp.{TcpListener, TcpStream};
mount core.io.protocols.{Read, Write, StreamError};

fn echo_once() -> Result<(), StreamError> {
    let listener = TcpListener.bind("127.0.0.1:7777")?;
    print("listening on 127.0.0.1:7777");
    let (accepted, _) = listener.accept()?;
    let mut stream: TcpStream = accepted;
    stream.set_read_timeout(Maybe.Some(5000))?;
    stream.set_write_timeout(Maybe.Some(5000))?;

    let mut buffer: List<Byte> = List.with_capacity(4096);
    while buffer.len() < 4096 { buffer.push(0); }
    loop {
        let count = stream.read(buffer.as_mut_slice())?;
        if count == 0 { break; }
        stream.write_all(&buffer.as_slice()[..count])?;
    }
    Result.Ok(())
}

fn main() {
    echo_once().unwrap();
}
```

`read` initializes only the first `count` bytes. The server writes that prefix,
not the unused remainder of the buffer. Its memory requirement does not grow
with the number of bytes sent during the connection.

## Client

Run this second complete program from another cog while the server is waiting:

```verum
mount core.net.tcp.{TcpStream, Shutdown};
mount core.io.protocols.{Read, Write, StreamError};

fn ping() -> Result<(), StreamError> {
    let mut stream = TcpStream.connect("127.0.0.1:7777")?;
    stream.set_read_timeout(Maybe.Some(5000))?;
    stream.set_write_timeout(Maybe.Some(5000))?;
    stream.write_all("ping\n".as_bytes())?;
    stream.shutdown(Shutdown.Write)?;

    let mut reply: [Byte; 5] = [0; 5];
    stream.read_exact(&mut reply[..])?;
    assert_eq(Text.from_utf8(&reply[..]).unwrap(), "ping\n");
    Result.Ok(())
}

fn main() {
    ping().unwrap();
    print("echo received");
}
```

The client knows the reply length, so it uses `read_exact`. Shutting down the
write half signals end-of-input to the server while leaving the read half
available for its reply. A protocol that keeps connections open instead needs
another boundary, such as a length prefix or a delimiter.

## Partial operations and empty buffers

`write` returns the number of bytes accepted by the transport. That number may
be smaller than the supplied slice (a single blocking call stages at most
4096 bytes per syscall). `Write.write_all` repeats the operation until all bytes
are written or an error occurs; a zero-progress write returns `WriteZero`.
Successful writing means that the local transport accepted the data, not that
the remote application processed or persisted it.

`read` can return fewer bytes than requested. With a nonempty destination,
`Ok(0)` means the peer has closed its write side. An empty destination also
returns zero and therefore cannot be used to detect disconnection.
`Read.read_exact` fills the whole destination or reports an error, including
`UnexpectedEof` on an unexpected end of input.

Synchronous operations accept byte slices, including slices into `List<Byte>`
and fixed arrays. Their observable unit is the byte, independent of the
container's internal representation. Binary data, including zero bytes, must
not be converted through text.

## Timeouts and error handling

`set_read_timeout` and `set_write_timeout` accept `Maybe.Some(milliseconds)`;
`Maybe.None` disables the corresponding socket timeout. These are socket-level
bounds on individual blocking operations. They do not impose a deadline on an
entire request. To bound the initial connect handshake itself, use
`TcpStream.connect_timeout(address, timeout_ms)`, which applies a single
millisecond budget across resolved endpoints (synchronous address resolution
counts toward the budget) and returns a blocking `TcpStream`.

Errors are `StreamError` values (re-exported as `IoError` in `core.io`). Inspect
`error.kind()` to obtain an `IoErrorKind`; do not pattern-match fictional
`IoError.Timeout` or `IoError.Cancelled` variants. Socket timeouts can surface
as `WouldBlock` or `TimedOut`, depending on the operating system.

| Error kind | Meaning and response |
|---|---|
| `WouldBlock`, `TimedOut` | No progress within the socket's operating constraints. Apply the application's retry or deadline policy. |
| `ConnectionReset`, `BrokenPipe` | The connection is no longer usable for the attempted operation. End that session. |
| `ConnectionRefused` | The destination refused the connection. Bound retries and backoff. |
| `AddrInUse` | The bind address is occupied. Select an available address or deliberately configure listener sharing. |
| `Interrupted` | A system call was interrupted. Retry only while the application still permits the operation. |
| `UnexpectedEof` | The peer ended the stream before `read_exact` completed. Treat the message as truncated. |

## Socket options and concurrent services

`set_nodelay(true)` disables Nagle's algorithm. Choose it based on the protocol's
latency and packet-size requirements. `set_keepalive(true)` enables TCP
keepalive; it does not replace application deadlines.

`TcpListener` and `TcpStream` are `affine` resource types that own their bound
or connected sockets. Passing either handle by value transfers ownership; borrow
a listener to accept connections or inspect `local_addr()`. Dropping the owner
closes the underlying file descriptor.

Backlog and listener sharing are selected at bind time with
`TcpListener.bind_with_backlog(address, backlog)` (default backlog is 1024) or
`TcpListener.bind_reuseport(address)`. A listen backlog is a kernel queue limit,
not a limit on active application handlers. Enforce the latter separately.

The async I/O surface (`AsyncRead`, `AsyncWrite`, `read_async`, `write_async`,
`write_all_bytes`, `read_cancellable`, `write_cancellable`) operates on
`List<Byte>` buffers (or `&[Byte]` for `write_all_bytes`). `AsyncRead.poll_read`
and `read_async` read up to `buf.capacity()` bytes (capped at 64 KiB per poll)
and append received bytes to `buf`, so pre-allocate capacity with
`List.with_capacity(...)`; synchronous `Read.read` instead overwrites a supplied
mutable slice. Do not interchange these buffer contracts. Also review
[eager async calls and task handles](/docs/cookbook/async-basics) before turning
a blocking accept loop into a concurrent service. An `async` modifier alone
does not establish concurrent handling, cancellation cleanup, or bounded drain.

## See also

- [Networking API](/docs/stdlib/net)
- [Weft listener and connection limits](/docs/stdlib/net/weft/listener)
- [Async / await basics](/docs/cookbook/async-basics)
- [Error handling](/docs/language/error-handling)
