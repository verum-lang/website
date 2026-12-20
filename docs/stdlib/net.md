---
sidebar_position: 1
title: net
description: TCP, UDP, HTTP, TLS and DNS through Verum networking and platform runtime interfaces.
status: partial
---

# `core.net` — Networking

Network APIs use Verum's system interface. Host interpreter handlers may
use Rust `std::net` and libc; generated AOT networking must obey the strict
no-libc target boundary. Both paths must implement the same API semantics.
See the [host and AOT dependency requirements](/docs/architecture/no-libc-architecture).

`core.net.url.Url.parse` parses a URL into its components. The `host()`
method returns the host from its authority. For a URL such as
`https://user@example.org:443/path`, the returned host is `example.org`.
A URL without an authority returns `None`. Mount `Url` from `core.net` for the general URL type and `HttpUrl` for the HTTP client's URL type.

The parsed URL also exposes its lowercase scheme through `scheme()` and its explicit numeric port through `port()`. The port is `None` when the URL omits it.

An HTTP transport implementing `core.net.http.HttpClient` can consume the
request with `request.into_parts()`. The tuple contains the method, URL, HTTP
version, headers and optional owned body. `None` and an explicitly supplied
empty body remain distinguishable.

Cloning a `core.net.http.Cookie` preserves its optional `SameSite` policy. A cookie without a policy omits the attribute from `to_set_cookie_header()`. An explicit `SameSite.None` produces `SameSite=None`. `SameSite.Lax` and `SameSite.Strict` retain their corresponding header values.

## DNS records

`core.net.dns.DnsRecord.record_type()` returns an owned `Text` containing
the record's mnemonic, such as `A`, `AAAA` or `MX`. The label remains
available after the record goes out of scope.

## TCP connection timeout

`core.net.tcp.TcpStream.connect_timeout(address, timeout_ms)` accepts a
`ToSocketAddrs` endpoint and a positive timeout in milliseconds. Candidate
connections share one monotonic budget. Synchronous name resolution also
consumes the budget and can return after the deadline. A successful call
returns a blocking stream supporting the standard `Read` and `Write` protocols.

A `SocketAddr` retains its IP address, IPv6 flow information and interface
scope when you call `with_port(port)`. Ports range from 0 to 65535. Use
`address.with_port(0)` to request an available port when binding a new socket.

## Socket timeouts and traffic class

On TCP streams and UDP sockets, `set_read_timeout` and `set_write_timeout`
affect one direction at a time. Pass `Maybe.None` to clear that timeout.
On Windows the timeout must fit an unsigned 32-bit millisecond value.

For UDP, `set_ip_tos` and `set_ipv6_tclass` request an outgoing traffic
class. The corresponding `set_ip_recvtos` and `set_ipv6_recvtclass` calls
request ancillary data for incoming datagrams. Check each result. A socket
provider can refuse an option. A successful request alone cannot establish
the traffic class a peer received.

## Socket ownership

A `TcpStream` or `UdpSocket` owns its socket handle. On Linux and macOS,
`try_clone()` returns a second handle to the same endpoint. Each handle
closes independently, so the duplicate can send and receive after the
original goes out of scope. On Windows, both methods return an I/O error
with kind `Unsupported`.

`TcpListener` and `UnixListener` are affine. Moving a listener transfers
ownership. Dropping the owner closes its descriptor. The value returned by
`as_raw_fd()` is borrowed. Duplicate it before giving another owner an
independently closable handle.

## Inherited listeners

On Linux and macOS, call `core.net.shutdown.listen_fds()` at startup,
before reusing descriptors or starting threads. It checks `LISTEN_PID`
against the current process and reads a positive decimal `LISTEN_FDS`.
If the supervisor supplies `LISTEN_PIDFDID`, the process must also be
able to verify its Linux pidfd identity. A successful call enables
close-on-exec on every advertised descriptor, starting at 3. An error
on a later descriptor can leave earlier descriptors marked close-on-exec.

`listen_fd(index)` looks up a zero-based position. Fetch all positions
before closing any descriptor. The environment is retained, and repeated
lookups return the same descriptor number.

Use `core.net.shutdown.tcp_listener_from_raw_fd(fd)` or
`core.net.shutdown.unix_listener_from_raw_fd(fd)` in an `unsafe` block
only if you exclusively own the descriptor and can prevent concurrent
close or replacement. The function checks the socket family, stream type
and listening state and enables close-on-exec. On success, use only
the returned listener. On `Err(IoError)`, you still own the descriptor.
Unix listener addresses must be representable as UTF-8. On other
platforms these functions return an unsupported-operation error.

## Unix-domain streams

On Linux and macOS, `core.net.unix.UnixListener.bind(&path)` creates a
local stream listener. A client uses `UnixStream.connect(&path)`. Both
`listener.accept()` and `listener.accept_async().await` return the peer
stream and its optional pathname. Remove a filesystem socket's pathname
after closing the listener if you need to reuse that name.

`UnixStream.read_async(&mut bytes).await` appends to a `List<Byte>` with
space reserved for the read. The result gives the number of bytes appended.
After the peer calls `shutdown(ShutdownKind.Write)`, a read returns zero
once previously sent bytes have been consumed.

Use `stream.peer_cred()` to query the kernel for the connected peer. A
successful result contains a `PeerCred` record with a process ID
(`pid: Int32`), an effective user ID (`uid: UInt32`) and an effective
group ID (`gid: UInt32`). A negative PID indicates an unknown process.
Use the result of the query when checking identity. Application code can
construct records with arbitrary numbers.

### Passing file descriptors

The `SCM_RIGHTS` implementation in `core/net/unix.vr` targets little-endian
64-bit Linux and macOS. Both methods return `Result<Int, FdPassingError>`.
Use `core.sys.common.FileDesc` for the descriptor type.
The count gives the number of payload bytes transferred. Supply a nonempty
byte slice. Each call handles up to 4096 bytes and 253 descriptors.

- `stream.send_fds(buf, fds)` borrows a `&[Byte]` and a `&[FileDesc]`.
  The sender retains ownership. After a positive short write, send the
  remaining bytes without repeating the descriptors.
- `stream.recv_fds(buf, fds)` writes into a `&mut [Byte]` and appends
  new descriptors to a `&mut List<FileDesc>`. The caller owns each new
  descriptor and must close it exactly once. If the peer sends only data,
  the list stays unchanged. `Ok(0)` indicates end of stream.

Linux sets close-on-exec when installing the descriptors. On macOS,
`recv_fds` sets the flag after receipt. Serialize the call with `fork`
and `exec` to prevent a child from inheriting descriptors in that interval.

On a receive error, the method closes any descriptors it recovered and
leaves existing entries untouched. The socket may already have consumed
the associated bytes.

| `FdPassingError` variant | Meaning |
| --- | --- |
| `Os(code)` | A system call failed with the platform's `errno`. |
| `Malformed(message)` | Invalid input or control data, including an empty byte slice or too many descriptors. |
| `ControlBufferTooSmall { need, have }` | The public fields give required and available space in bytes. On truncation, `need` can be a lower bound. |
| `NotImplemented(message)` | The build lacks descriptor passing for this target. |

Live socket checks cover descriptor transfer through the packaged macOS
interpreter. Linux execution and native binaries remain unverified.

## TLS transport

`core.net.tls` implements TLS 1.3 transport in pure Verum on top of
[`core.net.tls13`](/docs/stdlib/net/tls/) (RFC 8446), without requiring an
external C TLS library or separate host TLS provider.
`SystemCerts.load()` loads trusted root certificates from `SSL_CERT_FILE` (when
set and readable) and the operating system's canonical PEM bundles on macOS,
Linux, Windows, and FreeBSD.

`core.net.tls.TlsStream.connect` consumes a connected TCP stream, server name
(SNI), and client `TlsConfig`. A server passes its stream and a configuration
with an identity (`with_identity`) to `TlsStream.accept`.
`TlsConfig.is_server()` reports the configured role. An established stream
exposes its local address through `local_addr()` and accepts a socket timeout
through `set_read_timeout()`.

The MySQL and PostgreSQL adapters switch to encrypted I/O only after the
handshake succeeds. Weft's `Server.serve_tls` accepts TCP connections and
passes each one through the pure-Verum TLS 1.3 server handshake before
invoking HTTP.

## See also

- **[`core.net.tls13`](/docs/stdlib/net/tls/)** — pure-Verum TLS 1.3 protocol
  engine (RFC 8446).
- **[`core.net.quic`](/docs/stdlib/net/quic/)** — pure-Verum QUIC v1 transport
  (RFC 9000 / 9001 / 9002).
- **[`core.net.http3` / `core.net.h3`](/docs/stdlib/net/http3/)** — pure-Verum
  HTTP/3 and QPACK (RFC 9114 / 9204).
- **[`core.net.http2`](/docs/stdlib/http2)** — pure-Verum HTTP/2 framing,
  HPACK, and flow control.
- **[io](/docs/stdlib/io)** — `Read`/`Write`/`AsyncRead`/`AsyncWrite` protocols.
- **[async](/docs/stdlib/async)** — the executor driving network I/O.
- **[sys](/docs/stdlib/sys)** — V-LLSI syscalls beneath the network stack.
- **[encoding](/docs/stdlib/encoding)** — JSON / CBOR / MessagePack /
  Base64 / Base32 / Base58 / hex / PEM / JCS / JSON Pointer /
  varint / DER.
- **[security/auth-primitives](/docs/stdlib/security/auth-primitives)**
  — JWT / COSE / TOTP / password hashing / CSPRNG tokens /
  HPKE / Merkle.
- **[Weft reverse proxy](/docs/stdlib/net/weft/overview)** —
  connection-pool, health-check, load-balancer, circuit-breaker,
  retry, and rate-limiter middleware.
