---
sidebar_position: 1
title: net
description: "TCP, UDP, soket domain Unix, DNS, HTTP/1.1, HTTP/2, HTTP/3, QUIC, TLS 1.3, WebSocket, dan pembantu jaringan RFC."
status: partial
status_detail: "Ekspor ulang payung, URL, CIDR, cache HTTP, rentang HTTP, templat URI, serta modul daun HTTP/2, HTTP/3, QUIC, dan TLS 1.3 terpilih berstatus stable di bawah interpreter; TCP, UDP, Unix, DNS, resolusi, HTTP, klien HTTP/1.1, HTTP/2, HTTP/3, QUIC, TLS 1.3 (termasuk mesin keadaan jabat tangan klien/server dan sesi berkeadaan bertipe), WebSocket, proksi terbalik, Weft (payung beserta H3/TLS dan rangkaian per-submodul), pemadaman, dan negosiasi konten memiliki cakupan interpreter parsial sembari menunggu paritas lintas tingkat dan soket langsung yang lengkap."
locale: "id"
canonicalId: "stdlib/net"
canonicalSha256: "13000d403518059b"
slug: "/id/docs/stdlib/net"
---

# `core.net` — Jaringan {#core-net-networking}

`core.net` adalah subsistem jaringan domain milik Verum (**Ring 5 — domain**
dalam `core/rings.toml`, dengan nilai alamat murni di `core.net.addr` pada
**Ring 1 — platform** dan nilai URL di `core.net.url` pada **Ring 2 — data**).
Modul ini menyediakan soket transpor sinkron dan asinkron, pengurai DNS
murni-Verum, tumpukan protokol TLS 1.3 / QUIC / HTTP/2 / HTTP/3 murni-Verum,
klien HTTP/1.1, pembingkaian WebSocket, soket domain Unix dengan pengiriman
deskriptor, dan pengurai utilitas RFC.

API jaringan menargetkan antarmuka sistem V-LLSI Verum secara langsung. Handler
interpreter host dapat mendelegasikan melalui runtime platform host; jaringan
AOT yang dihasilkan harus mematuhi batas tanpa-libc target yang ketat (syscall
langsung di Linux dan FreeBSD, `libSystem.B.dylib` di macOS, ABI sistem
`kernel32.dll`/`ntdll.dll`/Winsock di Windows). Kedua jalur mengimplementasikan
semantik API yang sama. Lihat
[persyaratan dependensi host dan AOT](/id/docs/architecture/no-libc-architecture).

## Direktori submodul {#submodule-directory}

Mount tipe umum secara langsung dari `core.net` atau dari submodul khusus di
bawah ini.

| Modul | Jalur mount | Peran | Kesesuaian |
| --- | --- | --- | --- |
| Payung | `core.net` / `core.net.prelude` | Ekspor ulang tipe alamat, soket, DNS, HTTP, dan TLS inti | **stable** — [core-tests/net/mod](https://github.com/verum-lang/verum/tree/main/core-tests/net/mod) |
| Alamat | `core.net.addr` | `IpAddr`, `Ipv4Addr`, `Ipv6Addr`, `SocketAddr`, `SocketAddrV4`, `SocketAddrV6`, `AddrParseError` (Ring 1) | **partial** — [core-tests/net/addr](https://github.com/verum-lang/verum/tree/main/core-tests/net/addr) |
| Resolusi | `core.net.resolve` | Protokol `ToSocketAddrs` yang menjembatani literal numerik dan nama host DNS | **partial** — [core-tests/net/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/net/resolve) |
| TCP | `core.net.tcp` | `TcpStream`, `TcpListener`, `Incoming`, `Shutdown` (sinkron + asinkron) | **partial** — [core-tests/net/tcp](https://github.com/verum-lang/verum/tree/main/core-tests/net/tcp) |
| UDP | `core.net.udp` | Datagram `UdpSocket`, multicast, opsi kelas lalu lintas (sinkron + asinkron) | **partial** — [core-tests/net/udp](https://github.com/verum-lang/verum/tree/main/core-tests/net/udp) |
| Soket Unix | `core.net.unix` | `UnixStream`, `UnixListener`, `PeerCred`, `ShutdownKind`, pengiriman deskriptor `SCM_RIGHTS` | **partial** — [core-tests/net/unix](https://github.com/verum-lang/verum/tree/main/core-tests/net/unix) |
| DNS | `core.net.dns` | Pengurai kawat RFC 1035 (`Resolver`, `lookup_host`, `lookup_addr`, `DnsRecord`, `DnsError`) | **partial** — [core-tests/net/dns](https://github.com/verum-lang/verum/tree/main/core-tests/net/dns) |
| URL | `core.net.url` | `Url` RFC 3986 umum, `UrlError`, `percent_encode`, `percent_decode` (Ring 2) | **stable** — [core-tests/net/url](https://github.com/verum-lang/verum/tree/main/core-tests/net/url) |
| Tipe HTTP | `core.net.http` | `Method`, `StatusCode`, `Version`, `Headers`, `Request`, `Response`, `Cookie`, `HttpUrl`, `HttpClient`, `HttpHandler` | **partial** — [core-tests/net/http](https://github.com/verum-lang/verum/tree/main/core-tests/net/http) |
| Klien HTTP/1.1 | `core.net.http1_client` | `Http1Client` yang mengimplementasikan `HttpClient` di atas TCP dan TLS 1.3 | **partial** — [core-tests/net/http1_client](https://github.com/verum-lang/verum/tree/main/core-tests/net/http1_client) |
| Pengurai HTTP/1.1 | `core.net.http_parser` | `HttpParser` inkremental zero-copy, `HeaderView`, `ChunkedDecoder` | **partial** — [core-tests/net/http_parser](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_parser) |
| Transpor TLS | `core.net.tls` | `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` di atas TLS 1.3 murni-Verum | **partial** — [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| Mesin TLS 1.3 | [`core.net.tls13`](/id/docs/stdlib/net/tls/) | Lapisan rekaman RFC 8446 murni-Verum, jadwal kunci, jabat tangan `ClientSm`/`ServerSm`, dan sesi berkeadaan bertipe `TlsClient`/`TlsServer` | **partial** — [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| WebSocket | `core.net.websocket` | `WsFrame`, `WsOpcode`, `CloseCode`, `encode`/`decode`, penurunan kunci jabat tangan RFC 6455 | **partial** — [core-tests/net/websocket](https://github.com/verum-lang/verum/tree/main/core-tests/net/websocket) |
| HTTP/2 | [`core.net.http2`](/id/docs/stdlib/http2) | Frame RFC 7540 / 9113, HPACK (RFC 7541), FSM stream, pengaturan | **partial** — [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| QUIC | [`core.net.quic`](/id/docs/stdlib/net/quic/) | Transpor QUIC v1 murni-Verum (RFC 9000 / 9001 / 9002) | **partial** — [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| HTTP/3 | [`core.net.http3`](/id/docs/stdlib/net/http3/) / `core.net.h3` | HTTP/3 murni-Verum (RFC 9114) dan QPACK (RFC 9204) di atas QUIC | **partial** — [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| Proksi terbalik | [`core.net.proxy`](/id/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer`, `RateLimiter` | **partial** — [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| Server Weft | [`core.net.weft`](/id/docs/stdlib/net/weft/overview) | Kerangka kerja server HTTP bertipe, middleware, perutean, tekanan balik, SPIFFE | **partial** — [core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft) |
| Pemadaman & FD | `core.net.shutdown` | `GracefulShutdown`, `ConnectionGuard`, `listen_fds`, pembantu aktivasi soket | **partial** — [core-tests/net/shutdown](https://github.com/verum-lang/verum/tree/main/core-tests/net/shutdown) |
| Blok CIDR | `core.net.cidr` | Penguraian prefiks IPv4/IPv6 `Cidr`, `CidrSet`, keanggotaan, dan normalisasi | **stable** — [core-tests/net/cidr](https://github.com/verum-lang/verum/tree/main/core-tests/net/cidr) |
| Cache HTTP | `core.net.http_cache` | `CacheControl` RFC 9111, `current_age`, `freshness_lifetime_sec`, `decide` | **stable** — [core-tests/net/http_cache](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_cache) |
| Rentang HTTP | `core.net.http_range` | `parse_range_header` RFC 9110, `resolve_and_merge`, `encode_content_range` | **stable** — [core-tests/net/http_range](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_range) |
| Negosiasi konten | `core.net.content_negotiation` | `parse_accept`, `parse_accept_encoding`, `select_best_media`, `select_best_coding` | **partial** — [core-tests/net/content_negotiation](https://github.com/verum-lang/verum/tree/main/core-tests/net/content_negotiation) |
| Header tautan | `core.net.link_header` | `LinkEntry` RFC 8288, `parse`, `find_rel`, `format_link_header` | **partial** — [core-tests/net/link_header](https://github.com/verum-lang/verum/tree/main/core-tests/net/link_header) |
| Templat URI | `core.net.uri_template` | `UriTemplate.parse` RFC 6570, `expand`, `TemplateValue` | **stable** — [core-tests/net/uri_template](https://github.com/verum-lang/verum/tree/main/core-tests/net/uri_template) |
| IPv6 kanonis | `core.net.ipv6_canonical` | `format_ipv6` RFC 5952, `canonicalize`, `equal_addresses` | **partial** — [core-tests/net/ipv6_canonical](https://github.com/verum-lang/verum/tree/main/core-tests/net/ipv6_canonical) |

Dua modul internal tambahan (`public(in core.net)`) mendukung transpor dan kodek di atas tanpa memperluas API eksternal: `core.net.header_huffman` mengimplementasikan enkoder/dekoder Huffman RFC 7541 §5.2 bersama yang digunakan oleh HTTP/2 HPACK maupun HTTP/3 QPACK, dan `core.net.readiness` menyediakan future kesiapan-deskriptor `AsyncIoReady` non-pemblokiran yang digunakan bersama oleh transpor soket.

## Mulai cepat {#quick-start}

Urai titik akhir IPv4 dan URL RFC 3986 tanpa I/O jaringan sama sekali (baik `core.net.addr` maupun `core.net.url` berada di bawah lapisan soket):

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

## Memilih lapisan yang tepat {#choosing-the-right-layer}

| Kebutuhan | Modul utama | Tipe & titik masuk utama |
|---|---|---|
| Mengurai IP, CIDR, atau URL (tanpa I/O) | `core.net.addr`, `core.net.cidr`, `core.net.url` | `IpAddr`, `SocketAddr`, `Cidr`, `Url`, `UriTemplate` |
| Soket TCP, UDP, atau domain Unix mentah | `core.net.tcp`, `core.net.udp`, `core.net.unix` | `TcpStream`, `TcpListener`, `UdpSocket`, `UnixStream` |
| Transpor TCP terenkripsi (TLS 1.3) | `core.net.tls` (mesin: [`core.net.tls13`](/id/docs/stdlib/net/tls/)) | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` |
| Klien HTTP/1.1 atau HTTP/3 keluar | `core.net.http1_client`, [`core.net.http3`](/id/docs/stdlib/net/http3/) | `Http1Client`, `Http3Client`, `Request`, `Response` |
| Server HTTP & middleware produksi | [`core.net.weft`](/id/docs/stdlib/net/weft/overview) | `Router`, `Handler`, `ServiceBuilder`, lapisan tekanan balik & SPIFFE |
| Penyeimbangan beban, pemeriksaan kesehatan, ketahanan | [`core.net.proxy`](/id/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer` |
| Driver protokol kawat kustom | [`core.net.http2`](/id/docs/stdlib/http2), [`core.net.quic`](/id/docs/stdlib/net/quic/), `core.net.h3`, `core.net.websocket` | Kodek HPACK/QPACK, transpor QUIC v1, `WsFrame` |

## Alamat dan URL (`addr`, `resolve`, `url`) {#addresses-and-urls-addr-resolve-url}

`core.net.addr` berada di Ring 1 tanpa dependensi pada DNS sehingga lapisan
bawah (marshalling soket sistem, pencocokan SAN X.509) dapat membangun dan
memeriksa nilai IP tanpa menarik I/O jaringan. Resolusi nama host melalui
`ToSocketAddrs` berada terpisah di `core.net.resolve`.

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

    // Ikat port 0 agar OS memilih port efemeral; with_port mempertahankan
    // flowinfo dan scope_id IPv6 ketika diterapkan pada SocketAddr IPv6.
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

`core.net.url.Url.parse` mengembalikan `Maybe.None` dari `host()` untuk URL
tanpa otoritas, mengekspos skema huruf kecilnya melalui `scheme()`, dan
mengembalikan `Maybe.None` dari `port()` bila URL menghilangkan port eksplisit.
Mount `Url` dari `core.net` untuk tipe URL RFC 3986 umum dan `HttpUrl` untuk
tipe URL klien HTTP.

## TCP (`core.net.tcp`) {#tcp-core-net-tcp}

`TcpListener` dan `TcpStream` adalah tipe affine: memindahkan handle
mengalihkan kepemilikan, dan men-drop pemilik menutup deskriptor berkas.

```verum
mount core.net.tcp.{TcpListener, TcpStream, Shutdown};
mount core.io.protocols.{Read, Write};
mount core.io.{IoError};

fn echo_once() -> Result<(), IoError> {
    let listener = TcpListener.bind("127.0.0.1:0")?;
    let local = listener.local_addr()?;

    // Sambungkan dengan tenggat waktu monotonik bersama di semua titik ujung kandidat.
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

### Batas waktu koneksi TCP dan kepemilikan soket {#tcp-connection-timeout-and-socket-ownership}

- `TcpStream.connect_timeout(address, timeout_ms)` menerima titik ujung `ToSocketAddrs` apa pun dan batas waktu positif dalam milidetik. Koneksi kandidat berbagi satu anggaran monotonik. Resolusi nama sinkron juga mengonsumsi anggaran dan dapat kembali setelah tenggat waktu. Pemanggilan yang berhasil mengembalikan aliran pemblokiran yang mendukung `Read` dan `Write`.
- `TcpStream.connect_async(address)` dan `TcpListener.accept_async()` / `incoming_async()` mengekspos permukaan asinkron non-pemblokiran; `TcpListener.incoming()` mengembalikan iterator `Incoming` (mengimplementasikan baik `Iterator` maupun `IntoIterator` untuk perulangan langsung `for conn in listener.incoming()`); `TcpStream.read_async(&mut bytes)` dan `write_all_bytes(&bytes)` bekerja dengan `List<Byte>` dan `&[Byte]`.
- `set_read_timeout` dan `set_write_timeout` memengaruhi satu arah sekaligus. Berikan `Maybe.None` untuk menghapus batas waktu tersebut. Di Windows batas waktu harus muat dalam nilai milidetik 32-bit tak bertanda.
- Di Linux dan macOS, `TcpStream.try_clone()` mengembalikan handle kedua yang dapat ditutup secara independen ke titik ujung yang sama. Di Windows, `try_clone()` mengembalikan `IoError` berjenis `Unsupported`.
- `as_raw_fd()` meminjam `FileDesc` yang mendasarinya. Duplikasikan sebelum menyerahkan kepemilikan ke subsistem lain.

## UDP (`core.net.udp`) {#udp-core-net-udp}

`UdpSocket` adalah handle soket affine untuk datagram tanpa-koneksi
(`recv_from`/`send_to`) atau terkoneksi (`connect`/`recv`/`send`), dengan
kendali multicast dan kelas lalu lintas.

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

Untuk klasifikasi lalu lintas UDP, `set_ip_tos` dan `set_ipv6_tclass` meminta
kelas lalu lintas keluar, sedangkan `set_ip_recvtos` dan `set_ipv6_recvtclass`
meminta data tambahan untuk datagram masuk. Selalu periksa `Result` yang
dikembalikan: penyedia soket dapat menolak opsi, dan pemanggilan yang berhasil
saja tidak dapat membuktikan kelas lalu lintas apa yang diamati peer. Penerima
multicast mengonfigurasi keanggotaan grup dengan `join_multicast_v4` /
`leave_multicast_v4`, `set_multicast_ttl_v4`, dan `set_multicast_loop_v4`.
Seperti `TcpStream`, `UdpSocket.try_clone()` menduplikasi handle di Linux dan
macOS serta mengembalikan `Unsupported` di Windows.

## DNS (`core.net.dns`) {#dns-core-net-dns}

`core.net.dns` mengimplementasikan protokol kawat RFC 1035 di atas UDP dengan
cadangan TCP untuk respons terpotong dan penelusuran pointer-kompresi terbatas
(`DNS_MAX_POINTER_DEPTH = 16`).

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
        // DnsRecordEntry memiliki `record: DnsRecord` dan `ttl: Int` yang bersifat public.
        // record_type() mengembalikan mnemonik Text milik sendiri ("A", "AAAA", "MX", ...).
        let kind = entry.record.record_type();
        print(f"MX record ({kind}, ttl={entry.ttl})");
    }
    Result.Ok(())
}
```

`DnsRecord.record_type()` mengembalikan `Text` milik sendiri yang berisi
mnemonik rekaman (`A`, `AAAA`, `CNAME`, `NS`, `PTR`, `MX`, `TXT`, `SRV`, `SOA`),
sehingga label tetap valid setelah rekaman keluar dari cakupan. Titik masuk
asinkronnya adalah `lookup_host_async`, `lookup_addr_async`, dan `resolve_async`.

## Tipe HTTP dan klien HTTP/1.1 (`http`, `http1_client`) {#http-types-and-http-1-1-client-http-http1client}

`core.net.http` mendefinisikan tipe HTTP netral-protokol (`Method`, `StatusCode`,
`Version`, `Headers`, `Request`, `Response`, `Cookie`, `SameSite`, `HttpUrl`,
`ClientConfig`, `HttpPoolConfig`, `HttpClient`, `HttpHandler`).
`core.net.http1_client.Http1Client` mengimplementasikan `HttpClient` di atas TCP
dan TLS 1.3 murni-Verum.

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

- Transpor HTTP yang mengimplementasikan `core.net.http.HttpClient` dapat mengonsumsi permintaan dengan `request.into_parts()`, menghasilkan `(Method, Text, Version, Headers, Maybe<List<Byte>>)`. `Maybe.None` dan `Maybe.Some([])` tetap dapat dibedakan.
- Mengklon `Cookie` mempertahankan kebijakan `SameSite` opsionalnya. Cookie tanpa kebijakan menghilangkan atribut tersebut dari `to_set_cookie_header()`; `SameSite.None`, `SameSite.Lax`, dan `SameSite.Strict` memancarkan atribut `SameSite=` masing-masing.

## Transpor TLS {#tls-transport}

`core.net.tls` mengimplementasikan transpor TLS 1.3 dalam Verum murni di atas
[`core.net.tls13`](/id/docs/stdlib/net/tls/) (RFC 8446), tanpa memerlukan pustaka
TLS C eksternal atau penyedia TLS host terpisah. `SystemCerts.load()` memuat
sertifikat akar tepercaya dari `SSL_CERT_FILE` (bila diatur dan dapat dibaca)
serta bundel PEM kanonik sistem operasi pada macOS, Linux, Windows, dan
FreeBSD.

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

- `TlsStream.connect(tcp, server_name, &config)` mengonsumsi `TcpStream` yang tersambung, nama host SNI, dan `TlsConfig` klien.
- `TlsStream.accept(tcp, &config)` melakukan jabat tangan server menggunakan konfigurasi `TlsConfig.server().with_identity(cert, key)`. `TlsConfig.is_server()` melaporkan peran yang dikonfigurasi.
- Untuk kemudahan saat menyambung atau menerima secara langsung, `TlsConnector` (`from_config`, `connect(host, port)`) dan `TlsAcceptor` (`new(cert, key)`, `accept(tcp)`) membungkus `TlsConfig`.
- `TlsStream` yang telah tersambung mengekspos `local_addr()`, `set_read_timeout()`, `alpn_protocol()`, `negotiated_version()`, `peer_certificate()`, `peer_cert_hash_sha256()`, `export_keying_material(...)`, serta offload TLS kernel Linux melalui `enable_ktls(&mut self)`.
- Adaptor MySQL dan PostgreSQL beralih ke I/O terenkripsi hanya setelah jabat tangan berhasil. `Server.serve_tls` milik Weft menerima koneksi TCP dan menjalankan jabat tangan server TLS 1.3 murni-Verum sebelum memanggil HTTP.

## Aliran domain Unix dan pengiriman deskriptor (`core.net.unix`) {#unix-domain-streams-and-descriptor-passing-core-net-unix}

Di Linux dan macOS, `UnixListener` dan `UnixStream` menyediakan aliran IPC
lokal dengan kueri kredensial-peer kernel dan transfer deskriptor berkas
`SCM_RIGHTS`.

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

- Hapus nama jalur soket sistem berkas setelah menutup `UnixListener` jika Anda perlu menggunakan ulang jalur tersebut.
- `UnixStream.read_async(&mut bytes).await` menambahkan ke `List<Byte>` dengan kapasitas yang telah dicadangkan dan mengembalikan jumlah byte yang ditambahkan. Setelah peer memanggil `shutdown(ShutdownKind.Write)`, pembacaan mengembalikan `0` begitu byte tersangga habis dikuras.
- `stream.peer_cred()` mengkueri kernel dan mengembalikan `PeerCred { pid: Int32, uid: UInt32, gid: UInt32 }`. Nilai `pid` negatif menandakan proses tidak dikenal. Selalu andalkan `peer_cred()` untuk pemeriksaan identitas alih-alih rekaman `PeerCred` yang dibangun aplikasi.

### Mengirim deskriptor berkas (`SCM_RIGHTS`) {#passing-file-descriptors-scmrights}

`send_fds` dan `recv_fds` di `core.net.unix` menargetkan Linux dan macOS 64-bit
little-endian dan mengembalikan `Result<Int, FdPassingError>` menggunakan
`core.sys.common.FileDesc`. Berikan irisan byte tidak kosong; setiap pemanggilan
menangani hingga 4096 byte dan 253 deskriptor.

- `stream.send_fds(buf, fds)` meminjam `&[Byte]` dan `&[FileDesc]`; pengirim mempertahankan kepemilikan. Setelah penulisan pendek positif, kirim sisa byte payload tanpa mengulang deskriptornya.
- `stream.recv_fds(buf, fds)` menulis ke `&mut [Byte]` dan menambahkan deskriptor yang diterima ke `&mut List<FileDesc>`. Pemanggil memiliki setiap deskriptor yang diterima dan harus menutupnya tepat satu kali. `Result.Ok(0)` menandakan akhir aliran.
- Linux menyetel close-on-exec secara atomik saat memasang deskriptor yang diterima. Di macOS, `recv_fds` menyetel close-on-exec setelah penerimaan; serialisasikan pemanggilan dengan `fork`/`exec` agar proses anak tidak dapat mewarisi deskriptor pada jendela waktu tersebut. Pada galat penerimaan, deskriptor yang dipulihkan ditutup dan entri yang ada di `fds` tetap tidak tersentuh, meskipun soket mungkin telah mengonsumsi byte payload.

| Varian `FdPassingError` | Arti |
| --- | --- |
| `Os(code)` | Panggilan sistem gagal dengan `errno` platform. |
| `Malformed(message)` | Masukan atau data kendali tidak valid, termasuk irisan byte kosong atau terlalu banyak deskriptor. |
| `ControlBufferTooSmall { need, have }` | Ruang buffer tambahan yang dibutuhkan dan tersedia dalam byte; saat terpotong `need` dapat berupa batas bawah. |
| `NotImplemented(message)` | Platform target tidak memiliki dukungan pengiriman deskriptor. |

:::note{title="Verifikasi platform"}
Pemeriksaan soket langsung mencakup transfer deskriptor melalui interpreter macOS terpaket. Eksekusi Linux dan biner AOT native tetap belum terverifikasi untuk `SCM_RIGHTS`.
:::

## Pembingkaian WebSocket (`core.net.websocket`) {#websocket-framing-core-net-websocket}

`core.net.websocket` mengimplementasikan pembingkaian kawat RFC 6455 dan
penurunan kunci jabat tangan pembuka tanpa terikat pada perulangan soket
tertentu.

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

## Listener warisan dan pemadaman halus (`core.net.shutdown`) {#inherited-listeners-and-graceful-shutdown-core-net-shutdown}

`core.net.shutdown` menyediakan `GracefulShutdown` + `ConnectionGuard` affine
untuk melacak koneksi yang sedang berjalan terhadap `CancellationToken`, serta
aktivasi soket bergaya systemd di Linux dan macOS.

- Panggil `listen_fds()` satu kali saat startup sebelum menggunakan ulang deskriptor atau memunculkan utas. Fungsi ini memeriksa `LISTEN_PID` terhadap proses saat ini dan mengurai `LISTEN_FDS` desimal positif (serta memverifikasi `LISTEN_PIDFDID` di Linux bila diberikan), menandai setiap deskriptor yang diiklankan mulai dari fd 3 sebagai close-on-exec.
- Panggil `listen_fd(index)` (berbasis nol) untuk mengambil setiap deskriptor sebelum menutup salah satunya. Lingkungan dipertahankan sehingga pencarian berulang mengembalikan deskriptor yang sama.
- Gunakan `tcp_listener_from_raw_fd(fd)` atau `unix_listener_from_raw_fd(fd)` di dalam blok `unsafe` hanya bila Anda memiliki `fd` secara eksklusif dan mencegah penutupan atau penggantian konkuren. Setiap fungsi memvalidasi keluarga soket, tipe aliran, dan keadaan mendengar serta mengaktifkan close-on-exec. Pada `Result.Err(IoError)`, pemanggil mempertahankan kepemilikan `fd`. Jalur listener Unix harus UTF-8 valid. Platform yang tidak didukung mengembalikan galat operasi tidak didukung.

## Modul pembantu RFC {#rfc-helper-modules}

`core.net` menyertakan pengurai RFC dan mesin keputusan yang berdiri sendiri
dan berdisiplin alokasi, yang dapat digunakan di klien, server, CDN, dan proksi
terbalik:

| Modul | RFC | API utama |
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
    // 1. Keanggotaan CIDR
    let mut allow = CidrSet.new();
    let _ = allow.add_text(&"10.0.0.0/8");
    assert(allow.contains(&IpAddr.v4(10, 42, 0, 1)));

    // 2. Resolusi rentang HTTP (RFC 9110 §14)
    if let Result.Ok(rs) = parse_range_header(&"bytes=0-99, 50-199") {
        if let Result.Ok(merged) = resolve_and_merge(&rs, 1000_u64) {
            let hdr = encode_content_range(&merged[0], 1000_u64);
            assert_eq(hdr, "bytes 0-199/1000");
        }
    }

    // 3. Negosiasi konten
    let prefs = parse_accept(&"text/html;q=0.8, application/json;q=1.0");
    let offers: List<Text> = ["text/html", "application/json"];
    assert_eq(select_best_media(&prefs, &offers), Maybe.Some("application/json"));

    // 4. Direktif Cache-Control
    let cc = parse_cache_control(&"public, max-age=60, stale-while-revalidate=30");
    assert_eq(cc.max_age, Maybe.Some(60_u64));

    // 5. Pengurai permintaan HTTP/1.1 inkremental
    let mut parser = HttpParser.request();
    let raw = b"GET /health HTTP/1.1\r\nHost: example.com\r\n\r\n";
    if parser.feed(raw) is ParseProgress.Done { .. } {
        assert_eq(parser.path(raw), b"/health");
    }

    // 6. Header tautan (RFC 8288), templat URI (RFC 6570), IPv6 kanonis (RFC 5952)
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

## Lihat juga {#see-also}

- **[`core.net.tls13`](/id/docs/stdlib/net/tls/)** — mesin protokol TLS 1.3 murni-Verum (RFC 8446).
- **[`core.net.quic`](/id/docs/stdlib/net/quic/)** — transpor QUIC v1 murni-Verum (RFC 9000 / 9001 / 9002).
- **[`core.net.http3` / `core.net.h3`](/id/docs/stdlib/net/http3/)** — HTTP/3 dan QPACK murni-Verum (RFC 9114 / 9204).
- **[`core.net.http2`](/id/docs/stdlib/http2)** — pembingkaian HTTP/2 murni-Verum, HPACK, dan mesin keadaan stream.
- **[`core.net.proxy`](/id/docs/stdlib/proxy)** — pool upstream, pemeriksaan kesehatan, penyeimbang beban, pemutus sirkuit, percobaan ulang, dan primitif pembatas laju.
- **[`core.net.weft`](/id/docs/stdlib/net/weft/overview)** — kerangka kerja server HTTP dan proksi terbalik bertipe.
- **[`core.io`](/id/docs/stdlib/io)** — protokol `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[`core.async`](/id/docs/stdlib/async)** — eksekutor dan konkurensi terstruktur yang menggerakkan I/O jaringan.
- **[`core.sys`](/id/docs/stdlib/sys)** — syscall V-LLSI di bawah tumpukan jaringan.
- **[`core.encoding`](/id/docs/stdlib/encoding)** — JSON, CBOR, MessagePack, Base64, Base32, hex, PEM, varint, DER.
- **[Primitif autentikasi `core.security`](/id/docs/stdlib/security/auth-primitives)** — JWT, COSE, TOTP, hashing kata sandi, token CSPRNG, HPKE, Merkle.
