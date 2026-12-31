---
sidebar_position: 1
title: net
description: TCP, UDP, Unix-domain sockets, DNS, HTTP/1.1, HTTP/2, HTTP/3, QUIC, TLS 1.3, WebSocket, and RFC networking helpers.
status: partial
status_detail: "Umbrella re-exports, URL, CIDR, HTTP cache, HTTP range, URI template, and selected HTTP/2, HTTP/3, QUIC, and TLS 1.3 leaf modules are stable under the interpreter; TCP, UDP, Unix, DNS, resolution, HTTP, HTTP/1.1 client, HTTP/2, HTTP/3, QUIC, TLS 1.3 (including client/server handshake state machines and typed-state sessions), WebSocket, reverse proxy, Weft (umbrella plus H3/TLS and per-submodule suites), shutdown, and content negotiation carry partial interpreter coverage pending full cross-tier and live-socket parity."
---

# `core.net` — Networking

`core.net` is Verum's domain networking subsystem (**Ring 5 — domain** in `core/rings.toml`, with pure address values in `core.net.addr` at **Ring 1 — platform** and URL values in `core.net.url` at **Ring 2 — data**). It provides synchronous and asynchronous transport sockets, a pure-Verum DNS resolver, pure-Verum TLS 1.3 / QUIC / HTTP/2 / HTTP/3 protocol stacks, an HTTP/1.1 client, WebSocket framing, Unix-domain sockets with descriptor passing, and RFC utility parsers.

Network APIs target Verum's V-LLSI system interface directly. Host interpreter handlers may delegate through the host platform runtime; generated AOT networking must obey the strict no-libc target boundary (direct syscalls on Linux and FreeBSD, `libSystem.B.dylib` on macOS, `kernel32.dll`/`ntdll.dll`/Winsock system ABI on Windows). Both paths implement the same API semantics. See the [host and AOT dependency requirements](/docs/architecture/no-libc-architecture).

## Submodule directory

Mount common types directly from `core.net` or from the dedicated submodules below.

| Module | Mount path | Role | Conformance |
| --- | --- | --- | --- |
| Umbrella | `core.net` / `core.net.prelude` | Re-exports of core address, socket, DNS, HTTP, and TLS types | **stable** — [core-tests/net/mod](https://github.com/verum-lang/verum/tree/main/core-tests/net/mod) |
| Addresses | `core.net.addr` | `IpAddr`, `Ipv4Addr`, `Ipv6Addr`, `SocketAddr`, `SocketAddrV4`, `SocketAddrV6`, `AddrParseError` (Ring 1) | **partial** — [core-tests/net/addr](https://github.com/verum-lang/verum/tree/main/core-tests/net/addr) |
| Resolution | `core.net.resolve` | `ToSocketAddrs` protocol bridging numeric literals and DNS hostnames | **partial** — [core-tests/net/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/net/resolve) |
| TCP | `core.net.tcp` | `TcpStream`, `TcpListener`, `Incoming`, `Shutdown` (sync + async) | **partial** — [core-tests/net/tcp](https://github.com/verum-lang/verum/tree/main/core-tests/net/tcp) |
| UDP | `core.net.udp` | `UdpSocket` datagrams, multicast, traffic-class options (sync + async) | **partial** — [core-tests/net/udp](https://github.com/verum-lang/verum/tree/main/core-tests/net/udp) |
| Unix sockets | `core.net.unix` | `UnixStream`, `UnixListener`, `PeerCred`, `ShutdownKind`, `SCM_RIGHTS` descriptor passing | **partial** — [core-tests/net/unix](https://github.com/verum-lang/verum/tree/main/core-tests/net/unix) |
| DNS | `core.net.dns` | RFC 1035 wire resolver (`Resolver`, `lookup_host`, `lookup_addr`, `DnsRecord`, `DnsError`) | **partial** — [core-tests/net/dns](https://github.com/verum-lang/verum/tree/main/core-tests/net/dns) |
| URL | `core.net.url` | General RFC 3986 `Url`, `UrlError`, `percent_encode`, `percent_decode` (Ring 2) | **stable** — [core-tests/net/url](https://github.com/verum-lang/verum/tree/main/core-tests/net/url) |
| HTTP types | `core.net.http` | `Method`, `StatusCode`, `Version`, `Headers`, `Request`, `Response`, `Cookie`, `HttpUrl`, `HttpClient`, `HttpHandler` | **partial** — [core-tests/net/http](https://github.com/verum-lang/verum/tree/main/core-tests/net/http) |
| HTTP/1.1 client | `core.net.http1_client` | `Http1Client` implementing `HttpClient` over TCP and TLS 1.3 | **partial** — [core-tests/net/http1_client](https://github.com/verum-lang/verum/tree/main/core-tests/net/http1_client) |
| HTTP/1.1 parser | `core.net.http_parser` | Zero-copy incremental `HttpParser`, `HeaderView`, `ChunkedDecoder` | **partial** — [core-tests/net/http_parser](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_parser) |
| TLS transport | `core.net.tls` | `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` over pure-Verum TLS 1.3 | **partial** — [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| TLS 1.3 engine | [`core.net.tls13`](/docs/stdlib/net/tls/) | Pure-Verum RFC 8446 record layer, key schedule, `ClientSm`/`ServerSm` handshakes, and typed-state `TlsClient`/`TlsServer` sessions | **partial** — [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| WebSocket | `core.net.websocket` | RFC 6455 `WsFrame`, `WsOpcode`, `CloseCode`, `encode`/`decode`, handshake key derivation | **partial** — [core-tests/net/websocket](https://github.com/verum-lang/verum/tree/main/core-tests/net/websocket) |
| HTTP/2 | [`core.net.http2`](/docs/stdlib/http2) | RFC 7540 / 9113 frames, HPACK (RFC 7541), stream FSM, settings | **partial** — [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| QUIC | [`core.net.quic`](/docs/stdlib/net/quic/) | Pure-Verum QUIC v1 transport (RFC 9000 / 9001 / 9002) | **partial** — [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| HTTP/3 | [`core.net.http3`](/docs/stdlib/net/http3/) / `core.net.h3` | Pure-Verum HTTP/3 (RFC 9114) and QPACK (RFC 9204) over QUIC | **partial** — [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| Reverse proxy | [`core.net.proxy`](/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer`, `RateLimiter` | **partial** — [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| Weft server | [`core.net.weft`](/docs/stdlib/net/weft/overview) | Typed HTTP server framework, middleware, routing, backpressure, SPIFFE | **partial** — [core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft) |
| Shutdown & FDs | `core.net.shutdown` | `GracefulShutdown`, `ConnectionGuard`, `listen_fds`, socket activation helpers | **partial** — [core-tests/net/shutdown](https://github.com/verum-lang/verum/tree/main/core-tests/net/shutdown) |
| CIDR blocks | `core.net.cidr` | `Cidr`, `CidrSet` IPv4/IPv6 prefix parsing, containment, and normalization | **stable** — [core-tests/net/cidr](https://github.com/verum-lang/verum/tree/main/core-tests/net/cidr) |
| HTTP cache | `core.net.http_cache` | RFC 9111 `CacheControl`, `current_age`, `freshness_lifetime_sec`, `decide` | **stable** — [core-tests/net/http_cache](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_cache) |
| HTTP ranges | `core.net.http_range` | RFC 9110 `parse_range_header`, `resolve_and_merge`, `encode_content_range` | **stable** — [core-tests/net/http_range](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_range) |
| Content negotiation | `core.net.content_negotiation` | `parse_accept`, `parse_accept_encoding`, `select_best_media`, `select_best_coding` | **partial** — [core-tests/net/content_negotiation](https://github.com/verum-lang/verum/tree/main/core-tests/net/content_negotiation) |
| Link headers | `core.net.link_header` | RFC 8288 `LinkEntry`, `parse`, `find_rel`, `format_link_header` | **partial** — [core-tests/net/link_header](https://github.com/verum-lang/verum/tree/main/core-tests/net/link_header) |
| URI templates | `core.net.uri_template` | RFC 6570 `UriTemplate.parse`, `expand`, `TemplateValue` | **stable** — [core-tests/net/uri_template](https://github.com/verum-lang/verum/tree/main/core-tests/net/uri_template) |
| IPv6 canonical | `core.net.ipv6_canonical` | RFC 5952 `format_ipv6`, `canonicalize`, `equal_addresses` | **partial** — [core-tests/net/ipv6_canonical](https://github.com/verum-lang/verum/tree/main/core-tests/net/ipv6_canonical) |

Two additional internal modules (`public(in core.net)`) support the transports and codecs above without widening the external API: `core.net.header_huffman` implements the shared RFC 7541 §5.2 Huffman encoder/decoder used by both HTTP/2 HPACK and HTTP/3 QPACK, and `core.net.readiness` provides the non-blocking `AsyncIoReady` descriptor-readiness future shared by socket transports.

## Quick start {#quick-start}

Parse an IPv4 endpoint and an RFC 3986 URL with zero network I/O (both `core.net.addr` and `core.net.url` sit below the socket layer):

```verum
mount core.net.addr.{Ipv4Addr, SocketAddr};
mount core.net.url.Url;

fn main() {
    let ip = Ipv4Addr.parse(&"127.0.0.1").unwrap();
    assert(ip.is_loopback());
    let addr = SocketAddr.new_v4(ip, 8080);
    assert_eq(addr.port(), 8080);

    let url = Url.parse(&"https://example.org:8443/v1/health").unwrap();
    assert_eq(*url.scheme(), "https");
    assert_eq(url.port(), Maybe.Some(8443));
}
```

## Choosing the right layer {#choosing-the-right-layer}

| Need | Primary module(s) | Key types & entry points |
|---|---|---|
| Parse IPs, CIDRs, or URLs (no I/O) | `core.net.addr`, `core.net.cidr`, `core.net.url` | `IpAddr`, `SocketAddr`, `Cidr`, `Url`, `UriTemplate` |
| Raw TCP, UDP, or Unix-domain sockets | `core.net.tcp`, `core.net.udp`, `core.net.unix` | `TcpStream`, `TcpListener`, `UdpSocket`, `UnixStream` |
| Encrypted TCP transport (TLS 1.3) | `core.net.tls` (engine: [`core.net.tls13`](/docs/stdlib/net/tls/)) | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` |
| Outbound HTTP/1.1 or HTTP/3 client | `core.net.http1_client`, [`core.net.http3`](/docs/stdlib/net/http3/) | `Http1Client`, `Http3Client`, `Request`, `Response` |
| Production HTTP server & middleware | [`core.net.weft`](/docs/stdlib/net/weft/overview) | `Router`, `Handler`, `ServiceBuilder`, backpressure & SPIFFE layers |
| Load balancing, health checks, resilience | [`core.net.proxy`](/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer` |
| Custom wire-protocol drivers | [`core.net.http2`](/docs/stdlib/http2), [`core.net.quic`](/docs/stdlib/net/quic/), `core.net.h3`, `core.net.websocket` | HPACK/QPACK codecs, QUIC v1 transport, `WsFrame` |

## Addresses and URLs (`addr`, `resolve`, `url`)

`core.net.addr` lives at Ring 1 with no dependency on DNS so lower layers (system socket marshalling, X.509 SAN matching) can construct and inspect IP values without pulling in networking I/O. Hostname resolution via `ToSocketAddrs` lives separately in `core.net.resolve`.

```verum
mount core.net.addr.{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr, AddrParseError};
mount core.net.url.{Url, UrlError};

fn inspect_endpoints() -> Result<(), AddrParseError> {
    let v4 = Ipv4Addr.parse(&"192.168.1.10")?;
    assert(v4.is_private());
    assert(!v4.is_loopback());

    let v6 = Ipv6Addr.parse(&"fe80::1")?;
    assert(v6.is_link_local());

    let ip = IpAddr.V4(v4);
    assert(ip.is_ipv4());

    // Bind port 0 to let the OS choose an ephemeral port; with_port preserves
    // IPv6 flowinfo and scope_id when applied to an IPv6 SocketAddr.
    let bound = SocketAddr.new_v4(Ipv4Addr.localhost(), 8080).with_port(0);
    assert_eq(bound.port(), 0);
    Result.Ok(())
}

fn inspect_url() -> Result<(), UrlError> {
    let url = Url.parse(&"https://user@example.org:443/v1/items?limit=10")?;
    assert_eq(*url.scheme(), "https");
    assert_eq(url.port(), Maybe.Some(443));
    if let Maybe.Some(host) = url.host() {
        assert_eq(*host, "example.org");
    }
    Result.Ok(())
}
```

`core.net.url.Url.parse` returns `Maybe.None` from `host()` for URLs without an authority, exposes its lowercase scheme through `scheme()`, and returns `Maybe.None` from `port()` when the URL omits an explicit port. Mount `Url` from `core.net` for the general RFC 3986 URL type and `HttpUrl` for the HTTP client's URL type.

## TCP (`core.net.tcp`)

`TcpListener` and `TcpStream` are affine types: moving a handle transfers ownership, and dropping the owner closes the file descriptor.

```verum
mount core.net.tcp.{TcpListener, TcpStream, Shutdown};
mount core.io.protocols.{Read, Write};
mount core.io.{IoError};

fn echo_once() -> Result<(), IoError> {
    let listener = TcpListener.bind("127.0.0.1:0")?;
    let local = listener.local_addr()?;

    // Connect with a shared monotonic deadline across all candidate endpoints.
    let mut client = TcpStream.connect_timeout(local, 2_000)?;
    client.set_nodelay(true)?;
    client.set_read_timeout(Maybe.Some(1_000))?;
    client.set_write_timeout(Maybe.Some(1_000))?;

    let (mut server_conn, _peer) = listener.accept()?;
    let _ = client.write(b"ping")?;
    client.shutdown(Shutdown.Write)?;

    let mut buf: [Byte; 64] = [0; 64];
    let n = server_conn.read(&mut buf[..])?;
    assert_eq(n, 4);
    Result.Ok(())
}
```

### TCP connection timeout and socket ownership

- `TcpStream.connect_timeout(address, timeout_ms)` accepts any `ToSocketAddrs` endpoint and a positive timeout in milliseconds. Candidate connections share one monotonic budget. Synchronous name resolution also consumes the budget and can return after the deadline. A successful call returns a blocking stream supporting `Read` and `Write`.
- `TcpStream.connect_async(address)` and `TcpListener.accept_async()` / `incoming_async()` expose the non-blocking async surface; `TcpListener.incoming()` returns an `Incoming` iterator (implementing both `Iterator` and `IntoIterator` for direct `for conn in listener.incoming()` loops); `TcpStream.read_async(&mut bytes)` and `write_all_bytes(&bytes)` work with `List<Byte>` and `&[Byte]`.
- `set_read_timeout` and `set_write_timeout` affect one direction at a time. Pass `Maybe.None` to clear that timeout. On Windows the timeout must fit an unsigned 32-bit millisecond value.
- On Linux and macOS, `TcpStream.try_clone()` returns a second independently closable handle to the same endpoint. On Windows, `try_clone()` returns an `IoError` with kind `Unsupported`.
- `as_raw_fd()` borrows the underlying `FileDesc`. Duplicate it before handing ownership to another subsystem.

## UDP (`core.net.udp`)

`UdpSocket` is an affine socket handle for connectionless (`recv_from`/`send_to`) or connected (`connect`/`recv`/`send`) datagrams, with multicast and traffic-class controls.

```verum
mount core.net.udp.{UdpSocket};
mount core.net.addr.{Ipv4Addr};
mount core.io.{IoError};

fn udp_roundtrip() -> Result<(), IoError> {
    let server = UdpSocket.bind("127.0.0.1:0")?;
    let server_addr = server.local_addr()?;
    server.set_read_timeout(Maybe.Some(1_000))?;

    let client = UdpSocket.bind("127.0.0.1:0")?;
    let _ = client.send_to(b"hello", server_addr)?;

    let mut buf: [Byte; 1500] = [0; 1500];
    let (len, src) = server.recv_from(&mut buf[..])?;
    let _ = server.send_to(&buf[..len], src)?;
    Result.Ok(())
}
```

For UDP traffic classification, `set_ip_tos` and `set_ipv6_tclass` request an outgoing traffic class, while `set_ip_recvtos` and `set_ipv6_recvtclass` request ancillary data for incoming datagrams. Always inspect the returned `Result`: a socket provider may refuse an option, and a successful call alone cannot prove what traffic class a peer observed. Multicast receivers configure group membership with `join_multicast_v4` / `leave_multicast_v4`, `set_multicast_ttl_v4`, and `set_multicast_loop_v4`. Like `TcpStream`, `UdpSocket.try_clone()` duplicates the handle on Linux and macOS and returns `Unsupported` on Windows.

## DNS (`core.net.dns`)

`core.net.dns` implements the RFC 1035 wire protocol over UDP with TCP fallback for truncated responses and bounded compression-pointer following (`DNS_MAX_POINTER_DEPTH = 16`).

```verum
mount core.net.dns.{lookup_host, Resolver, DnsRecordType, DnsError};
mount core.net.addr.{Ipv4Addr};

fn query_dns() -> Result<(), DnsError> {
    let ips = lookup_host(&"example.com")?;
    for ip in ips.iter() {
        print(f"Address: {ip}");
    }

    let resolver = Resolver.new()
        .nameserver_ip(Ipv4Addr.new(1, 1, 1, 1))
        .timeout_ms(3_000)
        .retries(2);

    let entries = resolver.query(&"example.com", DnsRecordType.MX)?;
    for entry in entries.iter() {
        // DnsRecordEntry has public `record: DnsRecord` and `ttl: Int`.
        // record_type() returns an owned Text mnemonic ("A", "AAAA", "MX", ...).
        let kind = entry.record.record_type();
        print(f"MX record ({kind}, ttl={entry.ttl})");
    }
    Result.Ok(())
}
```

`DnsRecord.record_type()` returns an owned `Text` containing the record mnemonic (`A`, `AAAA`, `CNAME`, `NS`, `PTR`, `MX`, `TXT`, `SRV`, `SOA`), so the label remains valid after the record goes out of scope. Async entry points are `lookup_host_async`, `lookup_addr_async`, and `resolve_async`.

## HTTP types and HTTP/1.1 client (`http`, `http1_client`)

`core.net.http` defines protocol-neutral HTTP types (`Method`, `StatusCode`, `Version`, `Headers`, `Request`, `Response`, `Cookie`, `SameSite`, `HttpUrl`, `ClientConfig`, `HttpPoolConfig`, `HttpClient`, `HttpHandler`). `core.net.http1_client.Http1Client` implements `HttpClient` over TCP and pure-Verum TLS 1.3.

```verum
mount core.net.http.{Method, StatusCode, Headers, Request, Cookie, SameSite, HttpError};
mount core.net.http1_client.{Http1Client};

async fn fetch_json() -> Result<Text, HttpError> {
    let client = Http1Client.new();
    let req = Request.new(Method.Post, "https://api.example.com/v1/echo")
        .header(&"accept", &"application/json")
        .body_json("{\"ok\":true}");

    let resp = client.send_request(req).await?;
    if !resp.is_success() {
        return Result.Err(HttpError.InvalidResponse(
            f"unexpected status {resp.status_code().code()}",
        ));
    }
    Result.Ok(resp.body_text())
}

fn format_cookie() -> Text {
    let cookie = Cookie.new("session", "opaque-token")
        .with_path("/")
        .with_secure(true)
        .with_http_only(true)
        .with_same_site(SameSite.Lax);
    cookie.to_set_cookie_header()
}
```

- An HTTP transport implementing `core.net.http.HttpClient` can consume a request with `request.into_parts()`, yielding `(Method, Text, Version, Headers, Maybe<List<Byte>>)`. `Maybe.None` and `Maybe.Some([])` remain distinguishable.
- Cloning a `Cookie` preserves its optional `SameSite` policy. A cookie without a policy omits the attribute from `to_set_cookie_header()`; `SameSite.None`, `SameSite.Lax`, and `SameSite.Strict` emit their corresponding `SameSite=` attributes.

## TLS transport {#tls-transport}

`core.net.tls` implements TLS 1.3 transport in pure Verum on top of [`core.net.tls13`](/docs/stdlib/net/tls/) (RFC 8446), without requiring an external C TLS library or separate host TLS provider. `SystemCerts.load()` loads trusted root certificates from `SSL_CERT_FILE` (when set and readable) and the operating system's canonical PEM bundles on macOS, Linux, Windows, and FreeBSD.

```verum
mount core.net.tcp.{TcpStream};
mount core.net.tls.{TlsConfig, TlsStream, TlsVersion, SystemCerts, LegacyTlsError};

async fn connect_tls(host: &Text) -> Result<TlsStream, LegacyTlsError> {
    let tcp = match TcpStream.connect_async((host, 443)).await {
        Result.Ok(s) => s,
        Result.Err(e) => return Result.Err(LegacyTlsError.IoFailure(f"{e}")),
    };

    let config = TlsConfig.client()
        .with_min_version(TlsVersion.Tls13)
        .with_root_certs(SystemCerts.load())
        .with_alpn(["h2", "http/1.1"]);

    let stream = TlsStream.connect(tcp, host, &config).await?;
    let _ = stream.set_read_timeout(Maybe.Some(5_000));
    Result.Ok(stream)
}
```

- `TlsStream.connect(tcp, server_name, &config)` consumes a connected `TcpStream`, an SNI hostname, and a client `TlsConfig`.
- `TlsStream.accept(tcp, &config)` performs the server handshake using a `TlsConfig.server().with_identity(cert, key)` configuration. `TlsConfig.is_server()` reports the configured role.
- For convenience when connecting or accepting directly, `TlsConnector` (`from_config`, `connect(host, port)`) and `TlsAcceptor` (`new(cert, key)`, `accept(tcp)`) wrap `TlsConfig`.
- An established `TlsStream` exposes `local_addr()`, `set_read_timeout()`, `alpn_protocol()`, `negotiated_version()`, `peer_certificate()`, `peer_cert_hash_sha256()`, `export_keying_material(...)`, and Linux kernel TLS offload via `enable_ktls(&mut self)`.
- The MySQL and PostgreSQL adapters switch to encrypted I/O only after the handshake succeeds. Weft's `Server.serve_tls` accepts TCP connections and runs the pure-Verum TLS 1.3 server handshake before invoking HTTP.

## Unix-domain streams and descriptor passing (`core.net.unix`)

On Linux and macOS, `UnixListener` and `UnixStream` provide local IPC streams with kernel peer-credential queries and `SCM_RIGHTS` file-descriptor transfer.

```verum
mount core.net.unix.{UnixListener, UnixStream, ShutdownKind, UnixError};

async fn unix_ipc_example(path: &Text) -> Result<(), UnixError> {
    let listener = UnixListener.bind(path)?;
    let client = UnixStream.connect(path)?;
    let (mut server_conn, _peer_path) = listener.accept_async().await?;

    let cred = server_conn.peer_cred()?;
    print(f"peer pid={cred.pid} uid={cred.uid} gid={cred.gid}");

    let _ = client.shutdown(ShutdownKind.Write);
    let mut buf: List<Byte> = List.with_capacity(256);
    let n = server_conn.read_async(&mut buf).await?;
    assert_eq(n, 0);
    Result.Ok(())
}
```

- Remove a filesystem socket's pathname after closing `UnixListener` if you need to reuse that path.
- `UnixStream.read_async(&mut bytes).await` appends to a `List<Byte>` with reserved capacity and returns the number of bytes appended. After the peer calls `shutdown(ShutdownKind.Write)`, reading returns `0` once buffered bytes are drained.
- `stream.peer_cred()` queries the kernel and returns a `PeerCred { pid: Int32, uid: UInt32, gid: UInt32 }`. A negative `pid` indicates an unknown process. Always rely on `peer_cred()` for identity checks rather than application-constructed `PeerCred` records.

### Passing file descriptors (`SCM_RIGHTS`)

`send_fds` and `recv_fds` in `core.net.unix` target little-endian 64-bit Linux and macOS and return `Result<Int, FdPassingError>` using `core.sys.common.FileDesc`. Supply a nonempty byte slice; each call handles up to 4096 bytes and 253 descriptors.

- `stream.send_fds(buf, fds)` borrows `&[Byte]` and `&[FileDesc]`; the sender retains ownership. After a positive short write, send the remaining payload bytes without repeating the descriptors.
- `stream.recv_fds(buf, fds)` writes into `&mut [Byte]` and appends received descriptors to `&mut List<FileDesc>`. The caller owns each received descriptor and must close it exactly once. `Result.Ok(0)` indicates end of stream.
- Linux sets close-on-exec atomically when installing received descriptors. On macOS, `recv_fds` sets close-on-exec after receipt; serialize calls with `fork`/`exec` so child processes cannot inherit descriptors in that window. On a receive error, recovered descriptors are closed and existing entries in `fds` stay untouched, though the socket may have consumed payload bytes.

| `FdPassingError` variant | Meaning |
| --- | --- |
| `Os(code)` | A system call failed with the platform's `errno`. |
| `Malformed(message)` | Invalid input or control data, including an empty byte slice or too many descriptors. |
| `ControlBufferTooSmall { need, have }` | Required and available ancillary buffer space in bytes; on truncation `need` may be a lower bound. |
| `NotImplemented(message)` | Target platform lacks descriptor passing support. |

:::note{title="Platform verification"}
Live socket checks cover descriptor transfer through the packaged macOS interpreter. Linux execution and native AOT binaries remain unverified for `SCM_RIGHTS`.
:::

## WebSocket framing (`core.net.websocket`)

`core.net.websocket` implements RFC 6455 wire framing and opening-handshake key derivation without coupling to a specific socket loop.

```verum
mount core.net.websocket.{
    WsFrame, CloseCode, encode, decode, accept_key, WebSocketDecodeResult,
};

fn websocket_frame_roundtrip() {
    let accept = accept_key(&"dGhlIHNhbXBsZSBub25jZQ==");
    assert_eq(accept, "s3pPLMBiTxaQ9kYGzzhZRbK+xOo=");

    let frame = WsFrame.text(List.from_slice(b"hello"));
    let mut wire: List<Byte> = List.new();
    encode(&frame, Maybe.None, &mut wire);

    match decode(wire.as_slice(), false, 65_536) {
        WebSocketDecodeResult.Decoded { frame: decoded, consumed } => {
            assert_eq(consumed, wire.len());
            assert_eq(decoded.payload.len(), 5);
        },
        _ => panic("expected a complete unmasked WebSocket frame"),
    }

    let mut bye: List<Byte> = List.new();
    let close_frame = WsFrame.close(CloseCode.new(CloseCode.NORMAL), &"done");
    encode(&close_frame, Maybe.None, &mut bye);
}
```

## Inherited listeners and graceful shutdown (`core.net.shutdown`)

`core.net.shutdown` provides `GracefulShutdown` + affine `ConnectionGuard` for tracking in-flight connections against a `CancellationToken`, as well as systemd-style socket activation on Linux and macOS.

- Call `listen_fds()` once at startup before reusing descriptors or spawning threads. It checks `LISTEN_PID` against the current process and parses a positive decimal `LISTEN_FDS` (and verifies `LISTEN_PIDFDID` on Linux when supplied), marking each advertised descriptor starting at fd 3 close-on-exec.
- Call `listen_fd(index)` (zero-based) to retrieve every descriptor before closing any of them. The environment is retained so repeated lookups return the same descriptor.
- Use `tcp_listener_from_raw_fd(fd)` or `unix_listener_from_raw_fd(fd)` inside an `unsafe` block only when you exclusively own `fd` and prevent concurrent close or replacement. Each function validates the socket family, stream type, and listening state and enables close-on-exec. On `Result.Err(IoError)`, the caller retains ownership of `fd`. Unix listener paths must be valid UTF-8. Unsupported platforms return an unsupported-operation error.

## RFC helper modules

`core.net` ships standalone, allocation-disciplined RFC parsers and decision engines usable in clients, servers, CDNs, and reverse proxies:

| Module | RFC | Key API |
| --- | --- | --- |
| `core.net.cidr` | RFC 4632 / 4291 | `parse(&text)`, `Cidr.{contains, network_address, last_address, broadcast_address, normalize}`, `CidrSet` |
| `core.net.http_cache` | RFC 9111 | `parse(&cc)`, `current_age(&AgeInputs)`, `freshness_lifetime_sec(...)`, `decide(&DecisionInputs)` |
| `core.net.http_range` | RFC 9110 §14 | `parse_range_header(&hdr)`, `resolve_and_merge(&rs, total)`, `encode_content_range`, `encode_unsatisfiable` |
| `core.net.content_negotiation` | RFC 9110 §12 | `parse_accept`, `parse_accept_encoding`, `parse_accept_language`, `select_best_media`, `select_best_coding` |
| `core.net.http_parser` | RFC 9112 | `HttpParser.{request, response, feed}`, `HeaderView`, `ChunkedDecoder` |
| `core.net.link_header` | RFC 8288 | `parse(&hdr)`, `find_rel(&entries, &"next")`, `format_link_header(&entries)` |
| `core.net.uri_template` | RFC 6570 | `UriTemplate.parse(&tpl)`, `expand(&vars)`, `TemplateValue.{Str, List_}` |
| `core.net.ipv6_canonical` | RFC 5952 | `format_ipv6(&addr)`, `parse(&text)`, `canonicalize(&text)`, `equal_addresses(&a, &b)` |

```verum
mount core.net.cidr.{parse as parse_cidr, CidrSet};
mount core.net.addr.{IpAddr};
mount core.net.http_range.{parse_range_header, resolve_and_merge, encode_content_range};
mount core.net.content_negotiation.{parse_accept, select_best_media};
mount core.net.http_cache.{parse as parse_cache_control};
mount core.net.http_parser.{HttpParser, ParseProgress};
mount core.net.link_header.{parse as parse_links, find_rel};
mount core.net.uri_template.{UriTemplate, TemplateValue};
mount core.net.ipv6_canonical.{canonicalize};

fn rfc_helpers_demo() {
    // 1. CIDR containment
    let mut allow = CidrSet.new();
    let _ = allow.add_text(&"10.0.0.0/8");
    assert(allow.contains(&IpAddr.v4(10, 42, 0, 1)));

    // 2. HTTP Range resolution (RFC 9110 §14)
    if let Result.Ok(rs) = parse_range_header(&"bytes=0-99, 50-199") {
        if let Result.Ok(merged) = resolve_and_merge(&rs, 1000_u64) {
            let hdr = encode_content_range(&merged[0], 1000_u64);
            assert_eq(hdr, "bytes 0-199/1000");
        }
    }

    // 3. Content negotiation
    let prefs = parse_accept(&"text/html;q=0.8, application/json;q=1.0");
    let offers: List<Text> = ["text/html", "application/json"];
    assert_eq(select_best_media(&prefs, &offers), Maybe.Some("application/json"));

    // 4. Cache-Control directives
    let cc = parse_cache_control(&"public, max-age=60, stale-while-revalidate=30");
    assert_eq(cc.max_age, Maybe.Some(60_u64));

    // 5. Incremental HTTP/1.1 request parser
    let mut parser = HttpParser.request();
    let raw = b"GET /health HTTP/1.1\r\nHost: example.com\r\n\r\n";
    if parser.feed(raw) is ParseProgress.Done { .. } {
        assert_eq(parser.path(raw), b"/health");
    }

    // 6. Link header (RFC 8288), URI template (RFC 6570), IPv6 canonical (RFC 5952)
    if let Result.Ok(links) = parse_links(&"<https://api.example.com/items?page=2>; rel=\"next\"") {
        assert(find_rel(&links, &"next").is_some());
    }
    if let Result.Ok(tpl) = UriTemplate.parse(&"/users/{id}{?fields*}") {
        let mut vars: Map<Text, TemplateValue> = Map.new();
        vars.insert("id", TemplateValue.Str("42"));
        vars.insert("fields", TemplateValue.List_(["name", "email"]));
        assert_eq(tpl.expand(&vars), "/users/42?fields=name&fields=email");
    }
    if let Result.Ok(canon) = canonicalize(&"2001:0db8:0000:0000:0000:0000:0000:0001") {
        assert_eq(canon, "2001:db8::1");
    }
}
```

## See also

- **[`core.net.tls13`](/docs/stdlib/net/tls/)** — pure-Verum TLS 1.3 protocol engine (RFC 8446).
- **[`core.net.quic`](/docs/stdlib/net/quic/)** — pure-Verum QUIC v1 transport (RFC 9000 / 9001 / 9002).
- **[`core.net.http3` / `core.net.h3`](/docs/stdlib/net/http3/)** — pure-Verum HTTP/3 and QPACK (RFC 9114 / 9204).
- **[`core.net.http2`](/docs/stdlib/http2)** — pure-Verum HTTP/2 framing, HPACK, and stream state machine.
- **[`core.net.proxy`](/docs/stdlib/proxy)** — upstream pool, health check, load balancer, circuit breaker, retry, and rate limiter primitives.
- **[`core.net.weft`](/docs/stdlib/net/weft/overview)** — typed HTTP server and reverse-proxy framework.
- **[`core.io`](/docs/stdlib/io)** — `Read`/`Write`/`AsyncRead`/`AsyncWrite` protocols.
- **[`core.async`](/docs/stdlib/async)** — executor and structured concurrency driving network I/O.
- **[`core.sys`](/docs/stdlib/sys)** — V-LLSI syscalls beneath the network stack.
- **[`core.encoding`](/docs/stdlib/encoding)** — JSON, CBOR, MessagePack, Base64, Base32, hex, PEM, varint, DER.
- **[`core.security` auth primitives](/docs/stdlib/security/auth-primitives)** — JWT, COSE, TOTP, password hashing, CSPRNG tokens, HPKE, Merkle.
