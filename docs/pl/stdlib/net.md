---
sidebar_position: 1
title: net
description: "TCP, UDP, gniazda domeny Uniksa, DNS, HTTP/1.1, HTTP/2, HTTP/3, QUIC, TLS 1.3, WebSocket oraz pomocniki sieciowe RFC."
status: partial
status_detail: "Reeksporty parasola, URL, CIDR, pamięć podręczna HTTP, zakresy HTTP, szablony URI oraz wybrane moduły liściowe HTTP/2, HTTP/3, QUIC i TLS 1.3 są stabilne w interpreterze; TCP, UDP, Unix, DNS, rozwiązywanie nazw, HTTP, klient HTTP/1.1, HTTP/2, HTTP/3, QUIC, TLS 1.3 (w tym automaty stanów uzgadniania klient/serwer oraz sesje z typowanym stanem), WebSocket, reverse proxy, Weft (moduł zbiorczy oraz zestawy H3/TLS i dla poszczególnych podmodułów), zamykanie i negocjacja treści mają częściowe pokrycie w interpreterze do czasu osiągnięcia pełnego parytetu międzypoziomowego i dla gniazd na żywo."
locale: "pl"
canonicalId: "stdlib/net"
canonicalSha256: "43c17b4af6490545"
slug: "/pl/docs/stdlib/net"
---

# `core.net` — Sieć {#core-net-networking}

`core.net` to domenowy podsystem sieciowy języka Verum (**Ring 5 — domain** w `core/rings.toml`, z czystymi wartościami adresowymi w `core.net.addr` na poziomie **Ring 1 — platform** oraz wartościami URL w `core.net.url` na poziomie **Ring 2 — data**). Zapewnia synchroniczne i asynchroniczne gniazda transportowe, resolver DNS w czystym Verum, stosy protokołów TLS 1.3 / QUIC / HTTP/2 / HTTP/3 w czystym Verum, klienta HTTP/1.1, ramkowanie WebSocket, gniazda domeny Uniksa z przekazywaniem deskryptorów oraz parsery pomocnicze RFC.

Interfejsy API sieci odwołują się bezpośrednio do interfejsu systemowego V-LLSI języka Verum. Procedury obsługi interpretera hosta mogą delegować przez środowisko uruchomieniowe platformy hosta; generowana sieć AOT musi przestrzegać ścisłej granicy docelowej bez libc (bezpośrednie wywołania systemowe w Linux i FreeBSD, `libSystem.B.dylib` w macOS, systemowe ABI `kernel32.dll`/`ntdll.dll`/Winsock w Windows). Obie ścieżki implementują tę samą semantykę API. Zobacz [wymagania zależności hosta i AOT](/pl/docs/architecture/no-libc-architecture).

## Katalog podmodułów {#submodule-directory}

Montuj typowe typy bezpośrednio z `core.net` lub z dedykowanych podmodułów poniżej.

| Moduł | Ścieżka importu | Rola | Zgodność |
| --- | --- | --- | --- |
| Parasol | `core.net` / `core.net.prelude` | Reeksporty podstawowych typów adresów, gniazd, DNS, HTTP i TLS | **stable** — [core-tests/net/mod](https://github.com/verum-lang/verum/tree/main/core-tests/net/mod) |
| Adresy | `core.net.addr` | `IpAddr`, `Ipv4Addr`, `Ipv6Addr`, `SocketAddr`, `SocketAddrV4`, `SocketAddrV6`, `AddrParseError` (Ring 1) | **partial** — [core-tests/net/addr](https://github.com/verum-lang/verum/tree/main/core-tests/net/addr) |
| Rozwiązywanie nazw | `core.net.resolve` | Protokół `ToSocketAddrs` łączący literały numeryczne i nazwy hostów DNS | **partial** — [core-tests/net/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/net/resolve) |
| TCP | `core.net.tcp` | `TcpStream`, `TcpListener`, `Incoming`, `Shutdown` (sync + async) | **partial** — [core-tests/net/tcp](https://github.com/verum-lang/verum/tree/main/core-tests/net/tcp) |
| UDP | `core.net.udp` | Datagramy `UdpSocket`, multicast, opcje klasy ruchu (sync + async) | **partial** — [core-tests/net/udp](https://github.com/verum-lang/verum/tree/main/core-tests/net/udp) |
| Gniazda Unix | `core.net.unix` | `UnixStream`, `UnixListener`, `PeerCred`, `ShutdownKind`, przekazywanie deskryptorów `SCM_RIGHTS` | **partial** — [core-tests/net/unix](https://github.com/verum-lang/verum/tree/main/core-tests/net/unix) |
| DNS | `core.net.dns` | Przewodowy resolver RFC 1035 (`Resolver`, `lookup_host`, `lookup_addr`, `DnsRecord`, `DnsError`) | **partial** — [core-tests/net/dns](https://github.com/verum-lang/verum/tree/main/core-tests/net/dns) |
| URL | `core.net.url` | Ogólny `Url` wg RFC 3986, `UrlError`, `percent_encode`, `percent_decode` (Ring 2) | **stable** — [core-tests/net/url](https://github.com/verum-lang/verum/tree/main/core-tests/net/url) |
| Typy HTTP | `core.net.http` | `Method`, `StatusCode`, `Version`, `Headers`, `Request`, `Response`, `Cookie`, `HttpUrl`, `HttpClient`, `HttpHandler` | **partial** — [core-tests/net/http](https://github.com/verum-lang/verum/tree/main/core-tests/net/http) |
| Klient HTTP/1.1 | `core.net.http1_client` | `Http1Client` implementujący `HttpClient` nad TCP i TLS 1.3 | **partial** — [core-tests/net/http1_client](https://github.com/verum-lang/verum/tree/main/core-tests/net/http1_client) |
| Parser HTTP/1.1 | `core.net.http_parser` | Przyrostowy bezkopiowy `HttpParser`, `HeaderView`, `ChunkedDecoder` | **partial** — [core-tests/net/http_parser](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_parser) |
| Transport TLS | `core.net.tls` | `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` nad TLS 1.3 w czystym Verum | **partial** — [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| Silnik TLS 1.3 | [`core.net.tls13`](/pl/docs/stdlib/net/tls/) | Warstwa rekordów RFC 8446, harmonogram kluczy, uzgadniania `ClientSm`/`ServerSm` oraz sesje z typowanym stanem `TlsClient`/`TlsServer` w czystym Verum | **partial** — [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| WebSocket | `core.net.websocket` | RFC 6455 `WsFrame`, `WsOpcode`, `CloseCode`, `encode`/`decode`, wyprowadzanie klucza uzgadniania | **partial** — [core-tests/net/websocket](https://github.com/verum-lang/verum/tree/main/core-tests/net/websocket) |
| HTTP/2 | [`core.net.http2`](/pl/docs/stdlib/http2) | Ramki RFC 7540 / 9113, HPACK (RFC 7541), automat stanów strumienia, ustawienia | **partial** — [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| QUIC | [`core.net.quic`](/pl/docs/stdlib/net/quic/) | Transport QUIC v1 w czystym Verum (RFC 9000 / 9001 / 9002) | **partial** — [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| HTTP/3 | [`core.net.http3`](/pl/docs/stdlib/net/http3/) / `core.net.h3` | HTTP/3 (RFC 9114) i QPACK (RFC 9204) w czystym Verum nad QUIC | **partial** — [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| Reverse proxy | [`core.net.proxy`](/pl/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer`, `RateLimiter` | **partial** — [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| Serwer Weft | [`core.net.weft`](/pl/docs/stdlib/net/weft/overview) | Typowany szkielet serwera HTTP, middleware, routing, przeciwciśnienie, SPIFFE | **partial** — [core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft) |
| Zamykanie i FD | `core.net.shutdown` | `GracefulShutdown`, `ConnectionGuard`, `listen_fds`, pomocniki aktywacji gniazd | **partial** — [core-tests/net/shutdown](https://github.com/verum-lang/verum/tree/main/core-tests/net/shutdown) |
| Bloki CIDR | `core.net.cidr` | `Cidr`, `CidrSet` parsowanie prefiksów IPv4/IPv6, zawieranie i normalizacja | **stable** — [core-tests/net/cidr](https://github.com/verum-lang/verum/tree/main/core-tests/net/cidr) |
| Cache HTTP | `core.net.http_cache` | RFC 9111 `CacheControl`, `current_age`, `freshness_lifetime_sec`, `decide` | **stable** — [core-tests/net/http_cache](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_cache) |
| Zakresy HTTP | `core.net.http_range` | RFC 9110 `parse_range_header`, `resolve_and_merge`, `encode_content_range` | **stable** — [core-tests/net/http_range](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_range) |
| Negocjacja treści | `core.net.content_negotiation` | `parse_accept`, `parse_accept_encoding`, `select_best_media`, `select_best_coding` | **partial** — [core-tests/net/content_negotiation](https://github.com/verum-lang/verum/tree/main/core-tests/net/content_negotiation) |
| Nagłówki Link | `core.net.link_header` | RFC 8288 `LinkEntry`, `parse`, `find_rel`, `format_link_header` | **partial** — [core-tests/net/link_header](https://github.com/verum-lang/verum/tree/main/core-tests/net/link_header) |
| Szablony URI | `core.net.uri_template` | RFC 6570 `UriTemplate.parse`, `expand`, `TemplateValue` | **stable** — [core-tests/net/uri_template](https://github.com/verum-lang/verum/tree/main/core-tests/net/uri_template) |
| Kanoniczne IPv6 | `core.net.ipv6_canonical` | RFC 5952 `format_ipv6`, `canonicalize`, `equal_addresses` | **partial** — [core-tests/net/ipv6_canonical](https://github.com/verum-lang/verum/tree/main/core-tests/net/ipv6_canonical) |

Dwa dodatkowe wewnętrzne moduły (`public(in core.net)`) wspierają powyższe transporty i kodeki bez poszerzania zewnętrznego API: `core.net.header_huffman` implementuje współdzielony koder/dekoder Huffmana wg RFC 7541 §5.2 używany zarówno przez HPACK w HTTP/2, jak i QPACK w HTTP/3, a `core.net.readiness` udostępnia nieblokującą wartość future gotowości deskryptora `AsyncIoReady` współdzieloną przez transporty gniazd.

## Szybki start {#quick-start}

Sparsuj punkt końcowy IPv4 oraz adres URL zgodny z RFC 3986 bez żadnego sieciowego I/O (zarówno `core.net.addr`, jak i `core.net.url` leżą poniżej warstwy gniazd):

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

## Wybór właściwej warstwy {#choosing-the-right-layer}

| Potrzeba | Główne moduły | Kluczowe typy i punkty wejścia |
|---|---|---|
| Parsowanie adresów IP, CIDR lub URL (bez I/O) | `core.net.addr`, `core.net.cidr`, `core.net.url` | `IpAddr`, `SocketAddr`, `Cidr`, `Url`, `UriTemplate` |
| Surowe gniazda TCP, UDP lub domeny Uniksa | `core.net.tcp`, `core.net.udp`, `core.net.unix` | `TcpStream`, `TcpListener`, `UdpSocket`, `UnixStream` |
| Szyfrowany transport TCP (TLS 1.3) | `core.net.tls` (silnik: [`core.net.tls13`](/pl/docs/stdlib/net/tls/)) | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` |
| Wychodzący klient HTTP/1.1 lub HTTP/3 | `core.net.http1_client`, [`core.net.http3`](/pl/docs/stdlib/net/http3/) | `Http1Client`, `Http3Client`, `Request`, `Response` |
| Produkcyjny serwer HTTP i middleware | [`core.net.weft`](/pl/docs/stdlib/net/weft/overview) | `Router`, `Handler`, `ServiceBuilder`, warstwy przeciwciśnienia i SPIFFE |
| Równoważenie obciążenia, kontrole stanu, odporność | [`core.net.proxy`](/pl/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer` |
| Własne sterowniki protokołów przewodowych | [`core.net.http2`](/pl/docs/stdlib/http2), [`core.net.quic`](/pl/docs/stdlib/net/quic/), `core.net.h3`, `core.net.websocket` | Kodeki HPACK/QPACK, transport QUIC v1, `WsFrame` |

## Adresy i adresy URL (`addr`, `resolve`, `url`) {#addresses-and-urls-addr-resolve-url}

`core.net.addr` znajduje się na poziomie Ring 1 bez zależności od DNS, dzięki czemu niższe warstwy (systemowe marshallowanie gniazd, dopasowanie SAN X.509) mogą konstruować i badać wartości IP bez wciągania sieciowego I/O. Rozwiązywanie nazw hostów przez `ToSocketAddrs` znajduje się osobno w `core.net.resolve`.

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

    // Powiąż port 0, aby system wybrał port efemeryczny; with_port zachowuje
    // flowinfo i scope_id IPv6 dla SocketAddr IPv6.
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

`core.net.url.Url.parse` zwraca `Maybe.None` z `host()` dla adresów URL bez sekcji authority, udostępnia schemat zapisany małymi literami przez `scheme()` oraz zwraca `Maybe.None` z `port()`, gdy URL pomija jawny port. Montuj `Url` z `core.net` dla ogólnego typu URL wg RFC 3986 oraz `HttpUrl` dla typu URL klienta HTTP.

## TCP (`core.net.tcp`) {#tcp-core-net-tcp}

`TcpListener` i `TcpStream` są typami afinicznymi: przeniesienie uchwytu przekazuje własność, a porzucenie właściciela zamyka deskryptor pliku.

```verum
mount core.net.tcp.{TcpListener, TcpStream, Shutdown};
mount core.io.protocols.{Read, Write};
mount core.io.{IoError};

fn echo_once() -> Result<(), IoError> {
    let listener = TcpListener.bind("127.0.0.1:0")?;
    let local = listener.local_addr()?;

    // Połącz ze wspólnym monotonicznym terminem dla wszystkich kandydatów końcowych.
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

### Limit czasu połączenia TCP i własność gniazda {#tcp-connection-timeout-and-socket-ownership}

- `TcpStream.connect_timeout(address, timeout_ms)` akceptuje dowolny punkt końcowy `ToSocketAddrs` i dodatni limit czasu w milisekundach. Kandydujące połączenia dzielą jeden monotoniczny budżet. Synchroniczne rozwiązywanie nazw również zużywa ten budżet i może zakończyć się po upływie terminu. Udane wywołanie zwraca blokujący strumień obsługujący `Read` i `Write`.
- `TcpStream.connect_async(address)` oraz `TcpListener.accept_async()` / `incoming_async()` udostępniają nieblokującą powierzchnię asynchroniczną; `TcpListener.incoming()` zwraca iterator `Incoming` (implementujący zarówno `Iterator`, jak i `IntoIterator` do bezpośredniego użycia w pętlach `for conn in listener.incoming()`); `TcpStream.read_async(&mut bytes)` i `write_all_bytes(&bytes)` współpracują z `List<Byte>` oraz `&[Byte]`.
- `set_read_timeout` i `set_write_timeout` wpływają na jeden kierunek naraz. Przekaż `Maybe.None`, aby wyczyścić dany limit czasu. W systemie Windows limit czasu musi mieścić się w 32-bitowej wartości milisekund bez znaku.
- W systemach Linux i macOS `TcpStream.try_clone()` zwraca drugi, niezależnie zamykalny uchwyt do tego samego punktu końcowego. W systemie Windows `try_clone()` zwraca `IoError` rodzaju `Unsupported`.
- `as_raw_fd()` pożycza bazowy `FileDesc`. Zduplikuj go przed przekazaniem własności do innego podsystemu.

## UDP (`core.net.udp`) {#udp-core-net-udp}

`UdpSocket` jest afinicznym uchwytem gniazda dla bezpołączeniowych (`recv_from`/`send_to`) lub połączonych (`connect`/`recv`/`send`) datagramów, ze sterowaniem multicastem i klasą ruchu.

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

Dla klasyfikacji ruchu UDP `set_ip_tos` i `set_ipv6_tclass` żądają wychodzącej klasy ruchu, natomiast `set_ip_recvtos` i `set_ipv6_recvtclass` żądają danych pomocniczych dla przychodzących datagramów. Zawsze sprawdzaj zwracany `Result`: dostawca gniazda może odrzucić opcję, a samo udane wywołanie nie dowodzi, jaką klasę ruchu zaobserwował partner. Odbiorcy multicastu konfigurują przynależność do grupy przez `join_multicast_v4` / `leave_multicast_v4`, `set_multicast_ttl_v4` oraz `set_multicast_loop_v4`. Podobnie jak `TcpStream`, `UdpSocket.try_clone()` duplikuje uchwyt w systemach Linux i macOS, a w Windows zwraca `Unsupported`.

## DNS (`core.net.dns`) {#dns-core-net-dns}

`core.net.dns` implementuje protokół przewodowy RFC 1035 nad UDP z przełączeniem awaryjnym na TCP dla obciętych odpowiedzi i ograniczonym podążaniem za wskaźnikami kompresji (`DNS_MAX_POINTER_DEPTH = 16`).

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
        // DnsRecordEntry ma publiczne pola `record: DnsRecord` oraz `ttl: Int`.
        // record_type() zwraca posiadany Text z mnemonikiem ("A", "AAAA", "MX", ...).
        let kind = entry.record.record_type();
        print(f"MX record ({kind}, ttl={entry.ttl})");
    }
    Result.Ok(())
}
```

`DnsRecord.record_type()` zwraca posiadany `Text` zawierający mnemonik rekordu (`A`, `AAAA`, `CNAME`, `NS`, `PTR`, `MX`, `TXT`, `SRV`, `SOA`), dzięki czemu etykieta pozostaje ważna po wyjściu rekordu poza zakres. Asynchroniczne punkty wejścia to `lookup_host_async`, `lookup_addr_async` oraz `resolve_async`.

## Typy HTTP i klient HTTP/1.1 (`http`, `http1_client`) {#http-types-and-http-1-1-client-http-http1client}

`core.net.http` definiuje neutralne wobec protokołu typy HTTP (`Method`, `StatusCode`, `Version`, `Headers`, `Request`, `Response`, `Cookie`, `SameSite`, `HttpUrl`, `ClientConfig`, `HttpPoolConfig`, `HttpClient`, `HttpHandler`). `core.net.http1_client.Http1Client` implementuje `HttpClient` nad TCP oraz TLS 1.3 w czystym Verum.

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

- Transport HTTP implementujący `core.net.http.HttpClient` może przejąć żądanie przez `request.into_parts()`, otrzymując `(Method, Text, Version, Headers, Maybe<List<Byte>>)`. `Maybe.None` oraz `Maybe.Some([])` pozostają rozróżnialne.
- Klonowanie `Cookie` zachowuje opcjonalną politykę `SameSite`. Ciasteczko bez polityki pomija ten atrybut w `to_set_cookie_header()`; `SameSite.None`, `SameSite.Lax` i `SameSite.Strict` emitują odpowiadające im atrybuty `SameSite=`.

## Transport TLS {#tls-transport}

`core.net.tls` implementuje transport TLS 1.3 w czystym Verum na bazie [`core.net.tls13`](/pl/docs/stdlib/net/tls/) (RFC 8446), bez wymagania zewnętrznej biblioteki C TLS ani osobnego dostawcy TLS po stronie hosta. `SystemCerts.load()` wczytuje zaufane certyfikaty główne ze zmiennej `SSL_CERT_FILE` (gdy jest ustawiona i czytelna) oraz z kanonicznych pakietów PEM systemu operacyjnego w macOS, Linux, Windows i FreeBSD.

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

- `TlsStream.connect(tcp, server_name, &config)` konsumuje połączony `TcpStream`, nazwę hosta SNI oraz kliencką konfigurację `TlsConfig`.
- `TlsStream.accept(tcp, &config)` wykonuje uzgadnianie serwerowe z użyciem konfiguracji `TlsConfig.server().with_identity(cert, key)`. `TlsConfig.is_server()` zwraca skonfigurowaną rolę.
- Dla wygody przy bezpośrednim łączeniu lub akceptowaniu `TlsConnector` (`from_config`, `connect(host, port)`) i `TlsAcceptor` (`new(cert, key)`, `accept(tcp)`) opakowują `TlsConfig`.
- Nawiązany `TlsStream` udostępnia `local_addr()`, `set_read_timeout()`, `alpn_protocol()`, `negotiated_version()`, `peer_certificate()`, `peer_cert_hash_sha256()`, `export_keying_material(...)` oraz odciążanie jądrowym TLS w Linuksie przez `enable_ktls(&mut self)`.
- Adaptery MySQL i PostgreSQL przełączają się na szyfrowane I/O dopiero po udanym uzgodnieniu. Serwerowe `Server.serve_tls` w Weft akceptuje połączenia TCP i wykonuje uzgadnianie TLS 1.3 w czystym Verum przed wywołaniem obsługi HTTP.

## Strumienie domeny Uniksa i przekazywanie deskryptorów (`core.net.unix`) {#unix-domain-streams-and-descriptor-passing-core-net-unix}

W systemach Linux i macOS `UnixListener` oraz `UnixStream` zapewniają lokalne strumienie IPC z jądrowymi zapytaniami o poświadczenia partnera oraz transferem deskryptorów plików `SCM_RIGHTS`.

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

- Usuń ścieżkę pliku gniazda w systemie plików po zamknięciu `UnixListener`, jeśli musisz ponownie użyć tej ścieżki.
- `UnixStream.read_async(&mut bytes).await` dopisuje do `List<Byte>` o zarezerwowanej pojemności i zwraca liczbę dopisanych bajtów. Gdy partner wywoła `shutdown(ShutdownKind.Write)`, odczyt zwraca `0` po opróżnieniu zbuforowanych bajtów.
- `stream.peer_cred()` odpytuje jądro i zwraca `PeerCred { pid: Int32, uid: UInt32, gid: UInt32 }`. Ujemny `pid` oznacza nieznany proces. Do sprawdzania tożsamości zawsze polegaj na `peer_cred()`, a nie na rekordach `PeerCred` konstruowanych przez aplikację.

### Przekazywanie deskryptorów plików (`SCM_RIGHTS`) {#passing-file-descriptors-scmrights}

`send_fds` i `recv_fds` w `core.net.unix` są przeznaczone dla 64-bitowych systemów Linux i macOS little-endian i zwracają `Result<Int, FdPassingError>` z użyciem `core.sys.common.FileDesc`. Podaj niepusty wycinek bajtów; pojedyncze wywołanie obsługuje do 4096 bajtów oraz 253 deskryptorów.

- `stream.send_fds(buf, fds)` pożycza `&[Byte]` i `&[FileDesc]`; nadawca zachowuje własność. Po dodatnim krótkim zapisie wyślij pozostałe bajty ładunku bez powtarzania deskryptorów.
- `stream.recv_fds(buf, fds)` zapisuje do `&mut [Byte]` i dopisuje odebrane deskryptory do `&mut List<FileDesc>`. Wywołujący jest właścicielem każdego odebranego deskryptora i musi zamknąć go dokładnie raz. `Result.Ok(0)` oznacza koniec strumienia.
- Linux ustawia flagę close-on-exec atomowo podczas instalowania odebranych deskryptorów. W macOS `recv_fds` ustawia close-on-exec po odbiorze; serializuj wywołania z `fork`/`exec`, aby procesy potomne nie odziedziczyły deskryptorów w tym oknie czasowym. W razie błędu odbioru odzyskane deskryptory są zamykane, a istniejące wpisy w `fds` pozostają nietknięte, choć gniazdo mogło skonsumować bajty ładunku.

| Wariant `FdPassingError` | Znaczenie |
| --- | --- |
| `Os(code)` | Wywołanie systemowe nie powiodło się z platformowym kodem `errno`. |
| `Malformed(message)` | Nieprawidłowe dane wejściowe lub sterujące, w tym pusty wycinek bajtów albo zbyt wiele deskryptorów. |
| `ControlBufferTooSmall { need, have }` | Wymagana i dostępna przestrzeń bufora pomocniczego w bajtach; przy obcięciu `need` może być ograniczeniem dolnym. |
| `NotImplemented(message)` | Platforma docelowa nie obsługuje przekazywania deskryptorów. |

:::note{title="Weryfikacja platformowa"}
Sprawdzenia na gniazdach na żywo pokrywają transfer deskryptorów przez spakowany interpreter na macOS. Wykonanie w Linuksie oraz natywne binaria AOT pozostają niezweryfikowane dla `SCM_RIGHTS`.
:::

## Ramkowanie WebSocket (`core.net.websocket`) {#websocket-framing-core-net-websocket}

`core.net.websocket` implementuje przewodowe ramkowanie RFC 6455 oraz wyprowadzanie klucza otwierającego uzgadniania bez sprzężenia z konkretną pętlą gniazd.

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

## Odziedziczone nasłuchiwacze i łagodne zamykanie (`core.net.shutdown`) {#inherited-listeners-and-graceful-shutdown-core-net-shutdown}

`core.net.shutdown` udostępnia `GracefulShutdown` + afiniczny `ConnectionGuard` do śledzenia aktywnych połączeń względem `CancellationToken`, a także aktywację gniazd w stylu systemd w systemach Linux i macOS.

- Wywołaj `listen_fds()` raz przy starcie przed ponownym użyciem deskryptorów lub uruchomieniem wątków. Sprawdza ono `LISTEN_PID` względem bieżącego procesu i parsuje dodatnią dziesiętną wartość `LISTEN_FDS` (oraz weryfikuje `LISTEN_PIDFDID` w Linuksie, gdy jest podana), oznaczając każdy ogłoszony deskryptor począwszy od fd 3 jako close-on-exec.
- Wywołaj `listen_fd(index)` (indeksowanie od zera), aby pobrać każdy deskryptor przed zamknięciem któregokolwiek z nich. Środowisko zostaje zachowane, więc powtórne wyszukania zwracają ten sam deskryptor.
- Użyj `tcp_listener_from_raw_fd(fd)` lub `unix_listener_from_raw_fd(fd)` wewnątrz bloku `unsafe` tylko wtedy, gdy jesteś wyłącznym właścicielem `fd` i zapobiegasz współbieżnemu zamknięciu lub podmianie. Każda funkcja waliduje rodzinę gniazda, typ strumienia i stan nasłuchiwania oraz włącza close-on-exec. W razie `Result.Err(IoError)` wywołujący zachowuje własność `fd`. Ścieżki nasłuchiwacza Unix muszą być poprawnym UTF-8. Nieobsługiwane platformy zwracają błąd nieobsługiwanej operacji.

## Moduły pomocnicze RFC {#rfc-helper-modules}

`core.net` dostarcza samodzielne, zdyscyplinowane pamięciowo parsery RFC i silniki decyzyjne nadające się do użycia w klientach, serwerach, CDN-ach i reverse proxy:

| Moduł | RFC | Kluczowe API |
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
    // 1. Przynależność CIDR
    let mut allow = CidrSet.new();
    let _ = allow.add_text(&"10.0.0.0/8");
    assert(allow.contains(&IpAddr.v4(10, 42, 0, 1)));

    // 2. Rozwiązywanie zakresów HTTP Range (RFC 9110 §14)
    if let Result.Ok(rs) = parse_range_header(&"bytes=0-99, 50-199") {
        if let Result.Ok(merged) = resolve_and_merge(&rs, 1000_u64) {
            let hdr = encode_content_range(&merged[0], 1000_u64);
            assert_eq(hdr, "bytes 0-199/1000");
        }
    }

    // 3. Negocjacja treści
    let prefs = parse_accept(&"text/html;q=0.8, application/json;q=1.0");
    let offers: List<Text> = ["text/html", "application/json"];
    assert_eq(select_best_media(&prefs, &offers), Maybe.Some("application/json"));

    // 4. Dyrektywy Cache-Control
    let cc = parse_cache_control(&"public, max-age=60, stale-while-revalidate=30");
    assert_eq(cc.max_age, Maybe.Some(60_u64));

    // 5. Przyrostowy parser żądań HTTP/1.1
    let mut parser = HttpParser.request();
    let raw = b"GET /health HTTP/1.1\r\nHost: example.com\r\n\r\n";
    if parser.feed(raw) is ParseProgress.Done { .. } {
        assert_eq(parser.path(raw), b"/health");
    }

    // 6. Nagłówek Link (RFC 8288), szablon URI (RFC 6570), kanoniczne IPv6 (RFC 5952)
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

## Zobacz też {#see-also}

- **[`core.net.tls13`](/pl/docs/stdlib/net/tls/)** — silnik protokołu TLS 1.3 w czystym Verum (RFC 8446).
- **[`core.net.quic`](/pl/docs/stdlib/net/quic/)** — transport QUIC v1 w czystym Verum (RFC 9000 / 9001 / 9002).
- **[`core.net.http3` / `core.net.h3`](/pl/docs/stdlib/net/http3/)** — HTTP/3 i QPACK w czystym Verum (RFC 9114 / 9204).
- **[`core.net.http2`](/pl/docs/stdlib/http2)** — ramkowanie HTTP/2, HPACK oraz automat stanów strumienia w czystym Verum.
- **[`core.net.proxy`](/pl/docs/stdlib/proxy)** — pula serwerów nadrzędnych, kontrole kondycji, balancer obciążenia, wyłącznik automatyczny, ponawianie oraz ogranicznik przepustowości.
- **[`core.net.weft`](/pl/docs/stdlib/net/weft/overview)** — typowany szkielet serwera HTTP i reverse proxy.
- **[`core.io`](/pl/docs/stdlib/io)** — protokoły `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[`core.async`](/pl/docs/stdlib/async)** — egzekutor i współbieżność strukturalna napędzające sieciowe I/O.
- **[`core.sys`](/pl/docs/stdlib/sys)** — wywołania systemowe V-LLSI pod stosem sieciowym.
- **[`core.encoding`](/pl/docs/stdlib/encoding)** — JSON, CBOR, MessagePack, Base64, Base32, hex, PEM, varint, DER.
- **[Prymitywy uwierzytelniania `core.security`](/pl/docs/stdlib/security/auth-primitives)** — JWT, COSE, TOTP, skróty haseł, tokeny CSPRNG, HPKE, Merkle.
