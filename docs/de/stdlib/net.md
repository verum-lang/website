---
sidebar_position: 1
title: net
description: "TCP, UDP, Unix-Domain-Sockets, DNS, HTTP/1.1, HTTP/2, HTTP/3, QUIC, TLS 1.3, WebSocket und RFC-Netzwerkhelfer."
status: partial
status_detail: "Dachmodul-Re-Exporte sowie URL-, CIDR-, HTTP-Cache-, HTTP-Range-, URI-Template- und ausgewählte Blattmodule von HTTP/2, HTTP/3, QUIC und TLS 1.3 sind unter dem Interpreter stabil; TCP, UDP, Unix, DNS, Auflösung, HTTP, HTTP/1.1-Client, HTTP/2, HTTP/3, QUIC, TLS 1.3 (einschließlich Client-/Server-Handshake-Zustandsautomaten und Typzustandssitzungen), WebSocket, Reverse-Proxy, Weft (Dachmodul plus H3/TLS und Suiten pro Submodul), Shutdown und Content-Negotiation verfügen über partielle Interpreter-Abdeckung bis zur vollständigen Cross-Tier- und Live-Socket-Parität."
locale: "de"
canonicalId: "stdlib/net"
canonicalSha256: "43c17b4af6490545"
slug: "/de/docs/stdlib/net"
---

# `core.net` — Netzwerkprogrammierung {#core-net-networking}

`core.net` ist Verums Domänen-Netzwerksubsystem (**Ring 5 — domain** in
`core/rings.toml`, mit reinen Adresswerten in `core.net.addr` auf **Ring 1 —
platform** und URL-Werten in `core.net.url` auf **Ring 2 — data**). Es bietet
synchrone und asynchrone Transport-Sockets, einen DNS-Resolver in reinem Verum,
Protokollstacks für TLS 1.3 / QUIC / HTTP/2 / HTTP/3 in reinem Verum, einen
HTTP/1.1-Client, WebSocket-Framing, Unix-Domain-Sockets mit
Deskriptorweitergabe sowie RFC-Hilfsparser.

Netzwerk-APIs sprechen Verums V-LLSI-Systemschnittstelle direkt an.
Host-Interpreter-Handler dürfen über die Host-Plattformlaufzeit delegieren;
generiertes AOT-Networking muss die strikte Zero-libc-Zielgrenze einhalten
(direkte Syscalls unter Linux und FreeBSD, `libSystem.B.dylib` unter macOS,
`kernel32.dll`/`ntdll.dll`/Winsock-System-ABI unter Windows). Beide Pfade
implementieren dieselbe API-Semantik. Siehe die
[Host- und AOT-Abhängigkeitsanforderungen](/de/docs/architecture/no-libc-architecture).

## Submodul-Verzeichnis {#submodule-directory}

Binden Sie gängige Typen direkt über `core.net` oder aus den jeweiligen
Submodulen unten ein.

| Modul | Mount-Pfad | Rolle | Konformität |
| --- | --- | --- | --- |
| Dachmodul | `core.net` / `core.net.prelude` | Re-Exporte zentraler Adress-, Socket-, DNS-, HTTP- und TLS-Typen | **stable** — [core-tests/net/mod](https://github.com/verum-lang/verum/tree/main/core-tests/net/mod) |
| Adressen | `core.net.addr` | `IpAddr`, `Ipv4Addr`, `Ipv6Addr`, `SocketAddr`, `SocketAddrV4`, `SocketAddrV6`, `AddrParseError` (Ring 1) | **partial** — [core-tests/net/addr](https://github.com/verum-lang/verum/tree/main/core-tests/net/addr) |
| Auflösung | `core.net.resolve` | `ToSocketAddrs`-Protokoll als Brücke zwischen numerischen Literalen und DNS-Hostnamen | **partial** — [core-tests/net/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/net/resolve) |
| TCP | `core.net.tcp` | `TcpStream`, `TcpListener`, `Incoming`, `Shutdown` (sync + async) | **partial** — [core-tests/net/tcp](https://github.com/verum-lang/verum/tree/main/core-tests/net/tcp) |
| UDP | `core.net.udp` | `UdpSocket`-Datagramme, Multicast, Traffic-Class-Optionen (sync + async) | **partial** — [core-tests/net/udp](https://github.com/verum-lang/verum/tree/main/core-tests/net/udp) |
| Unix-Sockets | `core.net.unix` | `UnixStream`, `UnixListener`, `PeerCred`, `ShutdownKind`, `SCM_RIGHTS`-Deskriptorweitergabe | **partial** — [core-tests/net/unix](https://github.com/verum-lang/verum/tree/main/core-tests/net/unix) |
| DNS | `core.net.dns` | RFC-1035-Wire-Resolver (`Resolver`, `lookup_host`, `lookup_addr`, `DnsRecord`, `DnsError`) | **partial** — [core-tests/net/dns](https://github.com/verum-lang/verum/tree/main/core-tests/net/dns) |
| URL | `core.net.url` | Allgemeine RFC-3986-`Url`, `UrlError`, `percent_encode`, `percent_decode` (Ring 2) | **stable** — [core-tests/net/url](https://github.com/verum-lang/verum/tree/main/core-tests/net/url) |
| HTTP-Typen | `core.net.http` | `Method`, `StatusCode`, `Version`, `Headers`, `Request`, `Response`, `Cookie`, `HttpUrl`, `HttpClient`, `HttpHandler` | **partial** — [core-tests/net/http](https://github.com/verum-lang/verum/tree/main/core-tests/net/http) |
| HTTP/1.1-Client | `core.net.http1_client` | `Http1Client`, der `HttpClient` über TCP und TLS 1.3 implementiert | **partial** — [core-tests/net/http1_client](https://github.com/verum-lang/verum/tree/main/core-tests/net/http1_client) |
| HTTP/1.1-Parser | `core.net.http_parser` | Inkrementeller Zero-Copy-`HttpParser`, `HeaderView`, `ChunkedDecoder` | **partial** — [core-tests/net/http_parser](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_parser) |
| TLS-Transport | `core.net.tls` | `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` über TLS 1.3 in reinem Verum | **partial** — [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| TLS-1.3-Engine | [`core.net.tls13`](/de/docs/stdlib/net/tls/) | RFC-8446-Record-Schicht, Key-Schedule, `ClientSm`/`ServerSm`-Handshakes und Typzustandssitzungen `TlsClient`/`TlsServer` in reinem Verum | **partial** — [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| WebSocket | `core.net.websocket` | RFC-6455-`WsFrame`, `WsOpcode`, `CloseCode`, `encode`/`decode`, Handshake-Schlüsselableitung | **partial** — [core-tests/net/websocket](https://github.com/verum-lang/verum/tree/main/core-tests/net/websocket) |
| HTTP/2 | [`core.net.http2`](/de/docs/stdlib/http2) | RFC-7540/9113-Frames, HPACK (RFC 7541), Stream-FSM, Settings | **partial** — [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| QUIC | [`core.net.quic`](/de/docs/stdlib/net/quic/) | QUIC-v1-Transport in reinem Verum (RFC 9000 / 9001 / 9002) | **partial** — [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| HTTP/3 | [`core.net.http3`](/de/docs/stdlib/net/http3/) / `core.net.h3` | HTTP/3 (RFC 9114) und QPACK (RFC 9204) über QUIC in reinem Verum | **partial** — [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| Reverse-Proxy | [`core.net.proxy`](/de/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer`, `RateLimiter` | **partial** — [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| Weft-Server | [`core.net.weft`](/de/docs/stdlib/net/weft/overview) | Typisiertes HTTP-Server-Framework, Middleware, Routing, Backpressure, SPIFFE | **partial** — [core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft) |
| Shutdown & FDs | `core.net.shutdown` | `GracefulShutdown`, `ConnectionGuard`, `listen_fds`, Socket-Aktivierungshelfer | **partial** — [core-tests/net/shutdown](https://github.com/verum-lang/verum/tree/main/core-tests/net/shutdown) |
| CIDR-Blöcke | `core.net.cidr` | `Cidr`, `CidrSet` IPv4/IPv6-Präfix-Parsing, Containment und Normalisierung | **stable** — [core-tests/net/cidr](https://github.com/verum-lang/verum/tree/main/core-tests/net/cidr) |
| HTTP-Cache | `core.net.http_cache` | RFC-9111-`CacheControl`, `current_age`, `freshness_lifetime_sec`, `decide` | **stable** — [core-tests/net/http_cache](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_cache) |
| HTTP-Ranges | `core.net.http_range` | RFC-9110-`parse_range_header`, `resolve_and_merge`, `encode_content_range` | **stable** — [core-tests/net/http_range](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_range) |
| Content-Negotiation | `core.net.content_negotiation` | `parse_accept`, `parse_accept_encoding`, `select_best_media`, `select_best_coding` | **partial** — [core-tests/net/content_negotiation](https://github.com/verum-lang/verum/tree/main/core-tests/net/content_negotiation) |
| Link-Header | `core.net.link_header` | RFC-8288-`LinkEntry`, `parse`, `find_rel`, `format_link_header` | **partial** — [core-tests/net/link_header](https://github.com/verum-lang/verum/tree/main/core-tests/net/link_header) |
| URI-Templates | `core.net.uri_template` | RFC-6570-`UriTemplate.parse`, `expand`, `TemplateValue` | **stable** — [core-tests/net/uri_template](https://github.com/verum-lang/verum/tree/main/core-tests/net/uri_template) |
| Kanonisches IPv6 | `core.net.ipv6_canonical` | RFC-5952-`format_ipv6`, `canonicalize`, `equal_addresses` | **partial** — [core-tests/net/ipv6_canonical](https://github.com/verum-lang/verum/tree/main/core-tests/net/ipv6_canonical) |

Zwei weitere interne Module (`public(in core.net)`) unterstützen die oben genannten Transporte und Codecs, ohne die externe API zu erweitern: `core.net.header_huffman` implementiert den gemeinsam von HTTP/2 HPACK und HTTP/3 QPACK genutzten RFC-7541-§5.2-Huffman-Encoder/Decoder, und `core.net.readiness` stellt das nicht-blockierende `AsyncIoReady`-Future für die Deskriptor-Bereitschaft bereit, das von den Socket-Transporten gemeinsam genutzt wird.

## Schnellstart {#quick-start}

Parsen Sie einen IPv4-Endpunkt und eine RFC-3986-URL ganz ohne Netzwerk-E/A (sowohl `core.net.addr` als auch `core.net.url` liegen unterhalb der Socket-Schicht):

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

## Die richtige Schicht wählen {#choosing-the-right-layer}

| Bedarf | Primäre(s) Modul(e) | Wichtige Typen & Einstiegspunkte |
|---|---|---|
| IPs, CIDRs oder URLs parsen (ohne E/A) | `core.net.addr`, `core.net.cidr`, `core.net.url` | `IpAddr`, `SocketAddr`, `Cidr`, `Url`, `UriTemplate` |
| Rohe TCP-, UDP- oder Unix-Domain-Sockets | `core.net.tcp`, `core.net.udp`, `core.net.unix` | `TcpStream`, `TcpListener`, `UdpSocket`, `UnixStream` |
| Verschlüsselter TCP-Transport (TLS 1.3) | `core.net.tls` (Engine: [`core.net.tls13`](/de/docs/stdlib/net/tls/)) | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` |
| Ausgehender HTTP/1.1- oder HTTP/3-Client | `core.net.http1_client`, [`core.net.http3`](/de/docs/stdlib/net/http3/) | `Http1Client`, `Http3Client`, `Request`, `Response` |
| Produktiver HTTP-Server & Middleware | [`core.net.weft`](/de/docs/stdlib/net/weft/overview) | `Router`, `Handler`, `ServiceBuilder`, Backpressure- & SPIFFE-Schichten |
| Lastverteilung, Health-Checks, Resilienz | [`core.net.proxy`](/de/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer` |
| Eigene Wire-Protokolltreiber | [`core.net.http2`](/de/docs/stdlib/http2), [`core.net.quic`](/de/docs/stdlib/net/quic/), `core.net.h3`, `core.net.websocket` | HPACK-/QPACK-Codecs, QUIC-v1-Transport, `WsFrame` |

## Adressen und URLs (`addr`, `resolve`, `url`) {#addresses-and-urls-addr-resolve-url}

`core.net.addr` liegt auf Ring 1 ohne Abhängigkeit zu DNS, sodass tiefere
Schichten (System-Socket-Marshalling, X.509-SAN-Abgleich) IP-Werte konstruieren
und inspizieren können, ohne Netzwerk-I/O einzubinden. Die Hostnamenauflösung
über `ToSocketAddrs` liegt separat in `core.net.resolve`.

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

    // Port 0 binden, damit das Betriebssystem einen ephemeren Port wählt; with_port bewahrt
    // IPv6 flowinfo und scope_id bei Anwendung auf ein IPv6-SocketAddr.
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

`core.net.url.Url.parse` gibt aus `host()` für URLs ohne Authority `Maybe.None`
zurück, legt sein kleingeschriebenes Schema über `scheme()` offen und gibt aus
`port()` `Maybe.None` zurück, wenn die URL keinen expliziten Port angibt. Binden
Sie `Url` aus `core.net` für den allgemeinen RFC-3986-URL-Typ und `HttpUrl` für
den URL-Typ des HTTP-Clients ein.

## TCP (`core.net.tcp`) {#tcp-core-net-tcp}

`TcpListener` und `TcpStream` sind affine Typen: Das Verschieben eines Handles
überträgt die Eigentümerschaft, und das Verwerfen des Eigentümers schließt den
Dateideskriptor.

```verum
mount core.net.tcp.{TcpListener, TcpStream, Shutdown};
mount core.io.protocols.{Read, Write};
mount core.io.{IoError};

fn echo_once() -> Result<(), IoError> {
    let listener = TcpListener.bind("127.0.0.1:0")?;
    let local = listener.local_addr()?;

    // Mit gemeinsamem monotonem Timeout über alle Kandidaten-Endpunkte verbinden.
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

### TCP-Verbindungs-Timeout und Socket-Eigentümerschaft {#tcp-connection-timeout-and-socket-ownership}

- `TcpStream.connect_timeout(address, timeout_ms)` akzeptiert jeden
  `ToSocketAddrs`-Endpunkt und ein positives Timeout in Millisekunden.
  Kandidatenverbindungen teilen sich ein gemeinsames monotones Budget. Auch die
  synchrone Namensauflösung verbraucht das Budget und kann nach Ablauf der Frist
  zurückkehren. Ein erfolgreicher Aufruf gibt einen blockierenden Stream zurück,
  der `Read` und `Write` unterstützt.
- `TcpStream.connect_async(address)` und `TcpListener.accept_async()` /
  `incoming_async()` bilden die nicht-blockierende asynchrone Oberfläche;
  `TcpListener.incoming()` gibt einen `Incoming`-Iterator zurück (der sowohl
  `Iterator` als auch `IntoIterator` für direkte
  `for conn in listener.incoming()`-Schleifen implementiert);
  `TcpStream.read_async(&mut bytes)` und `write_all_bytes(&bytes)` arbeiten mit
  `List<Byte>` und `&[Byte]`.
- `set_read_timeout` und `set_write_timeout` wirken jeweils auf eine Richtung.
  Übergeben Sie `Maybe.None`, um das jeweilige Timeout zu löschen. Unter Windows
  muss das Timeout in einen vorzeichenlosen 32-Bit-Millisekundenwert passen.
- Unter Linux und macOS gibt `TcpStream.try_clone()` ein zweites unabhängig
  schließbares Handle auf denselben Endpunkt zurück. Unter Windows gibt
  `try_clone()` einen `IoError` mit der Art `Unsupported` zurück.
- `as_raw_fd()` leiht den zugrunde liegenden `FileDesc` aus. Duplizieren Sie ihn,
  bevor Sie die Eigentümerschaft an ein anderes Subsystem übergeben.

## UDP (`core.net.udp`) {#udp-core-net-udp}

`UdpSocket` ist ein affines Socket-Handle für verbindungslose
(`recv_from`/`send_to`) oder verbundene (`connect`/`recv`/`send`) Datagramme
mit Multicast- und Traffic-Class-Steuerung.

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

Für die UDP-Verkehrsklassifizierung fordern `set_ip_tos` und
`set_ipv6_tclass` eine ausgehende Verkehrsklasse an, während `set_ip_recvtos`
und `set_ipv6_recvtclass` Zusatzdaten für eingehende Datagramme anfordern.
Prüfen Sie stets das zurückgegebene `Result`: Ein Socket-Provider kann eine
Option ablehnen, und ein erfolgreicher Aufruf allein beweist nicht, welche
Verkehrsklasse ein Peer beobachtet hat. Multicast-Empfänger konfigurieren die
Gruppenmitgliedschaft mit `join_multicast_v4` / `leave_multicast_v4`,
`set_multicast_ttl_v4` und `set_multicast_loop_v4`. Wie `TcpStream` dupliziert
`UdpSocket.try_clone()` das Handle unter Linux und macOS und gibt unter
Windows `Unsupported` zurück.

## DNS (`core.net.dns`) {#dns-core-net-dns}

`core.net.dns` implementiert das RFC-1035-Wire-Protokoll über UDP mit
TCP-Fallback für abgeschnittene Antworten und begrenzter Verfolgung von
Komprimierungszeigern (`DNS_MAX_POINTER_DEPTH = 16`).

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
        // DnsRecordEntry besitzt die öffentlichen Felder `record: DnsRecord` und `ttl: Int`.
        // record_type() gibt ein eigenes Text-Mnemonik ("A", "AAAA", "MX", ...) zurück.
        let kind = entry.record.record_type();
        print(f"MX record ({kind}, ttl={entry.ttl})");
    }
    Result.Ok(())
}
```

`DnsRecord.record_type()` gibt einen eigenen `Text` mit dem Record-Mnemonik
(`A`, `AAAA`, `CNAME`, `NS`, `PTR`, `MX`, `TXT`, `SRV`, `SOA`) zurück, sodass
die Bezeichnung gültig bleibt, nachdem der Record den Gültigkeitsbereich verlässt.
Asynchrone Einstiegspunkte sind `lookup_host_async`, `lookup_addr_async` und
`resolve_async`.

## HTTP-Typen und HTTP/1.1-Client (`http`, `http1_client`) {#http-types-and-http-1-1-client-http-http1client}

`core.net.http` definiert protokollneutrale HTTP-Typen (`Method`, `StatusCode`,
`Version`, `Headers`, `Request`, `Response`, `Cookie`, `SameSite`, `HttpUrl`,
`ClientConfig`, `HttpPoolConfig`, `HttpClient`, `HttpHandler`).
`core.net.http1_client.Http1Client` implementiert `HttpClient` über TCP und
TLS 1.3 in reinem Verum.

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

- Ein HTTP-Transport, der `core.net.http.HttpClient` implementiert, kann eine
  Anfrage mit `request.into_parts()` konsumieren, was
  `(Method, Text, Version, Headers, Maybe<List<Byte>>)` liefert. `Maybe.None`
  und `Maybe.Some([])` bleiben unterscheidbar.
- Das Klonen eines `Cookie` bewahrt seine optionale `SameSite`-Richtlinie. Ein
  Cookie ohne Richtlinie lässt das Attribut in `to_set_cookie_header()` weg;
  `SameSite.None`, `SameSite.Lax` und `SameSite.Strict` geben die jeweils
  entsprechenden `SameSite=`-Attribute aus.

## TLS-Transport {#tls-transport}

`core.net.tls` implementiert TLS-1.3-Transport in reinem Verum auf Basis von
[`core.net.tls13`](/de/docs/stdlib/net/tls/) (RFC 8446), ohne eine externe
C-TLS-Bibliothek oder einen separaten Host-TLS-Provider zu benötigen.
`SystemCerts.load()` lädt vertrauenswürdige Stammzertifikate aus
`SSL_CERT_FILE` (sofern gesetzt und lesbar) sowie den kanonischen PEM-Bundles
des Betriebssystems unter macOS, Linux, Windows und FreeBSD.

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

- `TlsStream.connect(tcp, server_name, &config)` konsumiert einen verbundenen
  `TcpStream`, einen SNI-Hostnamen und eine Client-`TlsConfig`.
- `TlsStream.accept(tcp, &config)` führt den Server-Handshake mit einer
  Konfiguration `TlsConfig.server().with_identity(cert, key)` durch.
  `TlsConfig.is_server()` meldet die konfigurierte Rolle.
- Zur Vereinfachung beim direkten Verbinden oder Akzeptieren umschließen
  `TlsConnector` (`from_config`, `connect(host, port)`) und `TlsAcceptor`
  (`new(cert, key)`, `accept(tcp)`) die `TlsConfig`.
- Ein hergestellter `TlsStream` stellt `local_addr()`, `set_read_timeout()`,
  `alpn_protocol()`, `negotiated_version()`, `peer_certificate()`,
  `peer_cert_hash_sha256()`, `export_keying_material(...)` sowie Linux-Kernel-TLS-Offload
  über `enable_ktls(&mut self)` bereit.
- Die MySQL- und PostgreSQL-Adapter wechseln erst nach erfolgreichem Handshake
  auf verschlüsselte E/A. Wefts `Server.serve_tls` nimmt TCP-Verbindungen an und
  führt den TLS-1.3-Server-Handshake in reinem Verum durch, bevor HTTP aufgerufen
  wird.

## Unix-Domain-Streams und Deskriptorweitergabe (`core.net.unix`) {#unix-domain-streams-and-descriptor-passing-core-net-unix}

Unter Linux und macOS stellen `UnixListener` und `UnixStream` lokale IPC-Streams
mit Kernel-Peer-Credential-Abfragen und `SCM_RIGHTS`-Dateideskriptorübertragung
bereit.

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

- Entfernen Sie den Pfadnamen eines Dateisystem-Sockets nach dem Schließen von
  `UnixListener`, wenn Sie diesen Pfad wiederverwenden müssen.
- `UnixStream.read_async(&mut bytes).await` hängt an eine `List<Byte>` mit
  reservierter Kapazität an und gibt die Anzahl der angehängten Bytes zurück.
  Nachdem der Peer `shutdown(ShutdownKind.Write)` aufgerufen hat, gibt das
  Lesen `0` zurück, sobald gepufferte Bytes geleert sind.
- `stream.peer_cred()` fragt den Kernel ab und gibt ein
  `PeerCred { pid: Int32, uid: UInt32, gid: UInt32 }` zurück. Ein negatives `pid`
  weist auf einen unbekannten Prozess hin. Verlassen Sie sich bei
  Identitätsprüfungen stets auf `peer_cred()` und niemals auf
  anwendungsseitig konstruierte `PeerCred`-Records.

### Dateideskriptoren weitergeben (`SCM_RIGHTS`) {#passing-file-descriptors-scmrights}

`send_fds` und `recv_fds` in `core.net.unix` zielen auf Little-Endian-64-Bit-Linux
und -macOS und geben `Result<Int, FdPassingError>` unter Verwendung von
`core.sys.common.FileDesc` zurück. Übergeben Sie ein nicht-leeres Byte-Slice;
jeder Aufruf verarbeitet bis zu 4096 Bytes und 253 Deskriptoren.

- `stream.send_fds(buf, fds)` leiht `&[Byte]` und `&[FileDesc]` aus; der Sender
  behält die Eigentümerschaft. Nach einem positiven Teil-Schreibvorgang senden Sie
  die verbleibenden Nutzdaten-Bytes, ohne die Deskriptoren zu wiederholen.
- `stream.recv_fds(buf, fds)` schreibt in `&mut [Byte]` und hängt empfangene
  Deskriptoren an `&mut List<FileDesc>` an. Der Aufrufer besitzt jeden
  empfangenen Deskriptor und muss ihn genau einmal schließen. `Result.Ok(0)`
  signalisiert das Ende des Streams.
- Linux setzt `close-on-exec` atomar beim Installieren empfangener Deskriptoren.
  Unter macOS setzt `recv_fds` `close-on-exec` nach dem Empfang; serialisieren
  Sie Aufrufe mit `fork`/`exec`, damit Kindprozesse Deskriptoren in diesem
  Zeitfenster nicht erben können. Bei einem Empfangsfehler werden bereits
  übernommene Deskriptoren geschlossen und bestehende Einträge in `fds` bleiben
  unberührt, obwohl der Socket Nutzdaten-Bytes konsumiert haben kann.

| `FdPassingError`-Variante | Bedeutung |
| --- | --- |
| `Os(code)` | Ein Systemaufruf ist mit dem `errno` der Plattform fehlgeschlagen. |
| `Malformed(message)` | Ungültige Eingabe- oder Steuerdaten, einschließlich eines leeren Byte-Slices oder zu vieler Deskriptoren. |
| `ControlBufferTooSmall { need, have }` | Erforderlicher und verfügbarer Zusatzpufferplatz in Bytes; bei Abschneiden kann `need` eine untere Schranke sein. |
| `NotImplemented(message)` | Die Zielplattform unterstützt keine Deskriptorweitergabe. |

:::note{title="Plattformverifikation"}
Live-Socket-Prüfungen decken die Deskriptorübertragung über den paketierten
macOS-Interpreter ab. Die Ausführung unter Linux sowie native AOT-Binaries
sind für `SCM_RIGHTS` noch unverifiziert.
:::

## WebSocket-Framing (`core.net.websocket`) {#websocket-framing-core-net-websocket}

`core.net.websocket` implementiert RFC-6455-Wire-Framing und die
Schlüsselableitung für den Eröffnungs-Handshake ohne Kopplung an eine bestimmte
Socket-Schleife.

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

## Geerbte Listener und Graceful Shutdown (`core.net.shutdown`) {#inherited-listeners-and-graceful-shutdown-core-net-shutdown}

`core.net.shutdown` stellt `GracefulShutdown` + affinen `ConnectionGuard` zur
Verfolgung laufender Verbindungen gegen ein `CancellationToken` sowie
Socket-Aktivierung im systemd-Stil unter Linux und macOS bereit.

- Rufen Sie `listen_fds()` einmalig beim Start auf, bevor Sie Deskriptoren
  wiederverwenden oder Threads starten. Es prüft `LISTEN_PID` gegen den
  aktuellen Prozess, parst ein positives dezimales `LISTEN_FDS` (und prüft unter
  Linux `LISTEN_PIDFDID`, falls angegeben) und markiert jeden angekündigten
  Deskriptor ab fd 3 mit `close-on-exec`.
- Rufen Sie `listen_fd(index)` (nullbasiert) auf, um jeden Deskriptor
  abzurufen, bevor einer davon geschlossen wird. Die Umgebung bleibt erhalten,
  sodass wiederholte Abfragen denselben Deskriptor zurückgeben.
- Verwenden Sie `tcp_listener_from_raw_fd(fd)` oder
  `unix_listener_from_raw_fd(fd)` innerhalb eines `unsafe`-Blocks nur dann,
  wenn Sie `fd` exklusiv besitzen und gleichzeitiges Schließen oder Ersetzen
  ausschließen. Jede Funktion prüft Socket-Familie, Stream-Typ und
  Listening-Zustand und aktiviert `close-on-exec`. Bei `Result.Err(IoError)`
  behält der Aufrufer die Eigentümerschaft über `fd`. Unix-Listener-Pfade müssen
  gültiges UTF-8 sein. Nicht unterstützte Plattformen geben einen
  Unsupported-Operation-Fehler zurück.

## RFC-Hilfsmodule {#rfc-helper-modules}

`core.net` liefert eigenständige, allokationsdisziplinierte RFC-Parser und
Entscheidungs-Engines für den Einsatz in Clients, Servern, CDNs und
Reverse-Proxys:

| Modul | RFC | Zentrale API |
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
    // 1. CIDR-Zugehörigkeit
    let mut allow = CidrSet.new();
    let _ = allow.add_text(&"10.0.0.0/8");
    assert(allow.contains(&IpAddr.v4(10, 42, 0, 1)));

    // 2. HTTP-Range-Auflösung (RFC 9110 §14)
    if let Result.Ok(rs) = parse_range_header(&"bytes=0-99, 50-199") {
        if let Result.Ok(merged) = resolve_and_merge(&rs, 1000_u64) {
            let hdr = encode_content_range(&merged[0], 1000_u64);
            assert_eq(hdr, "bytes 0-199/1000");
        }
    }

    // 3. Content Negotiation
    let prefs = parse_accept(&"text/html;q=0.8, application/json;q=1.0");
    let offers: List<Text> = ["text/html", "application/json"];
    assert_eq(select_best_media(&prefs, &offers), Maybe.Some("application/json"));

    // 4. Cache-Control-Direktiven
    let cc = parse_cache_control(&"public, max-age=60, stale-while-revalidate=30");
    assert_eq(cc.max_age, Maybe.Some(60_u64));

    // 5. Inkrementeller HTTP/1.1-Anfrage-Parser
    let mut parser = HttpParser.request();
    let raw = b"GET /health HTTP/1.1\r\nHost: example.com\r\n\r\n";
    if parser.feed(raw) is ParseProgress.Done { .. } {
        assert_eq(parser.path(raw), b"/health");
    }

    // 6. Link-Header (RFC 8288), URI-Template (RFC 6570), kanonisches IPv6 (RFC 5952)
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

## Siehe auch {#see-also}

- **[`core.net.tls13`](/de/docs/stdlib/net/tls/)** — TLS-1.3-Protokoll-Engine in reinem Verum (RFC 8446).
- **[`core.net.quic`](/de/docs/stdlib/net/quic/)** — QUIC-v1-Transport in reinem Verum (RFC 9000 / 9001 / 9002).
- **[`core.net.http3` / `core.net.h3`](/de/docs/stdlib/net/http3/)** — HTTP/3 und QPACK in reinem Verum (RFC 9114 / 9204).
- **[`core.net.http2`](/de/docs/stdlib/http2)** — HTTP/2-Framing, HPACK und Stream-Zustandsautomat in reinem Verum.
- **[`core.net.proxy`](/de/docs/stdlib/proxy)** — Upstream-Pool, Health-Check, Load-Balancer, Circuit-Breaker, Retry- und Rate-Limiter-Primitive.
- **[`core.net.weft`](/de/docs/stdlib/net/weft/overview)** — typisiertes HTTP-Server- und Reverse-Proxy-Framework.
- **[`core.io`](/de/docs/stdlib/io)** — `Read`/`Write`/`AsyncRead`/`AsyncWrite`-Protokolle.
- **[`core.async`](/de/docs/stdlib/async)** — Executor und strukturierte Nebenläufigkeit als Antrieb für Netzwerk-I/O.
- **[`core.sys`](/de/docs/stdlib/sys)** — V-LLSI-Syscalls unter dem Netzwerk-Stack.
- **[`core.encoding`](/de/docs/stdlib/encoding)** — JSON, CBOR, MessagePack, Base64, Base32, Hex, PEM, Varint, DER.
- **[`core.security`-Auth-Primitive](/de/docs/stdlib/security/auth-primitives)** — JWT, COSE, TOTP, Passwort-Hashing, CSPRNG-Tokens, HPKE, Merkle.
