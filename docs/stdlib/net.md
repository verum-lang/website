---
sidebar_position: 1
title: net
description: TCP, UDP, HTTP, TLS and DNS through Verum networking and platform runtime interfaces.
status: partial
---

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
once previously sent bytes have been consumed. `send_fds` and `recv_fds`
currently return `FdPassingError.NotImplemented`.

## TLS transport

`core.net.tls.TlsStream.connect` consumes a connected TCP stream and a
client configuration. A server passes its stream and a configuration with
an identity to `TlsStream.accept`. `TlsConfig.is_server()` reports the
configured role. An established stream exposes its local address through
`local_addr()` and accepts a socket timeout through `set_read_timeout()`.

The MySQL and PostgreSQL adapters switch to encrypted I/O only after the
handshake succeeds. Weft's `Server.serve_tls` accepts TCP connections and
passes each one through the server handshake before invoking HTTP. These
handshake operations require a TLS provider in the runtime.

## See also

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
