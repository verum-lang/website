---
sidebar_position: 1
title: net
description: "TCP, UDP, socket di dominio Unix, DNS, HTTP/1.1, HTTP/2, HTTP/3, QUIC, TLS 1.3, WebSocket e helper di rete RFC."
status: partial
status_detail: "Le riesportazioni dell'ombrello, URL, CIDR, cache HTTP, intervalli HTTP, URI template e moduli foglia selezionati di HTTP/2, HTTP/3, QUIC e TLS 1.3 sono stabili sotto l'interprete; TCP, UDP, Unix, DNS, risoluzione, HTTP, client HTTP/1.1, HTTP/2, HTTP/3, QUIC, TLS 1.3 (incluse macchine a stati dell'handshake client/server e sessioni a stato tipizzato), WebSocket, reverse proxy, Weft (ombrello più H3/TLS e suite per singolo sottomodulo), arresto e negoziazione dei contenuti hanno copertura parziale nell'interprete in attesa della piena parità cross-tier e con socket dal vivo."
locale: "it"
canonicalId: "stdlib/net"
canonicalSha256: "43c17b4af6490545"
slug: "/it/docs/stdlib/net"
---

# `core.net` — Networking {#core-net-networking}

`core.net` è il sottosistema di rete di dominio di Verum (**Ring 5 — domain** in
`core/rings.toml`, con valori di indirizzo puri in `core.net.addr` al
**Ring 1 — platform** e valori URL in `core.net.url` al **Ring 2 — data**).
Fornisce socket di trasporto sincroni e asincroni, un resolver DNS in puro
Verum, stack di protocollo TLS 1.3 / QUIC / HTTP/2 / HTTP/3 in puro Verum, un
client HTTP/1.1, framing WebSocket, socket di dominio Unix con passaggio di
descrittori e parser di utilità RFC.

Le API di rete puntano direttamente all'interfaccia di sistema V-LLSI di Verum.
I gestori dell'interprete host possono delegare tramite il runtime della
piattaforma host; il networking AOT generato deve rispettare il rigoroso
confine target senza libc (syscall dirette su Linux e FreeBSD,
`libSystem.B.dylib` su macOS, ABI di sistema `kernel32.dll`/`ntdll.dll`/Winsock
su Windows). Entrambi i percorsi implementano la stessa semantica delle API.
Vedi i [requisiti delle dipendenze per host e AOT](/it/docs/architecture/no-libc-architecture).

## Elenco dei sottomoduli {#submodule-directory}

Monta i tipi comuni direttamente da `core.net` oppure dai sottomoduli dedicati
riportati sotto.

| Modulo | Percorso di mount | Ruolo | Conformità |
| --- | --- | --- | --- |
| Ombrello | `core.net` / `core.net.prelude` | Riesportazioni dei tipi principali di indirizzo, socket, DNS, HTTP e TLS | **stable** — [core-tests/net/mod](https://github.com/verum-lang/verum/tree/main/core-tests/net/mod) |
| Indirizzi | `core.net.addr` | `IpAddr`, `Ipv4Addr`, `Ipv6Addr`, `SocketAddr`, `SocketAddrV4`, `SocketAddrV6`, `AddrParseError` (Ring 1) | **partial** — [core-tests/net/addr](https://github.com/verum-lang/verum/tree/main/core-tests/net/addr) |
| Risoluzione | `core.net.resolve` | Protocollo `ToSocketAddrs` che collega letterali numerici e hostname DNS | **partial** — [core-tests/net/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/net/resolve) |
| TCP | `core.net.tcp` | `TcpStream`, `TcpListener`, `Incoming`, `Shutdown` (sync + async) | **partial** — [core-tests/net/tcp](https://github.com/verum-lang/verum/tree/main/core-tests/net/tcp) |
| UDP | `core.net.udp` | Datagrammi `UdpSocket`, multicast, opzioni di classe di traffico (sync + async) | **partial** — [core-tests/net/udp](https://github.com/verum-lang/verum/tree/main/core-tests/net/udp) |
| Socket Unix | `core.net.unix` | `UnixStream`, `UnixListener`, `PeerCred`, `ShutdownKind`, passaggio di descrittori `SCM_RIGHTS` | **partial** — [core-tests/net/unix](https://github.com/verum-lang/verum/tree/main/core-tests/net/unix) |
| DNS | `core.net.dns` | Resolver wire RFC 1035 (`Resolver`, `lookup_host`, `lookup_addr`, `DnsRecord`, `DnsError`) | **partial** — [core-tests/net/dns](https://github.com/verum-lang/verum/tree/main/core-tests/net/dns) |
| URL | `core.net.url` | `Url` generale RFC 3986, `UrlError`, `percent_encode`, `percent_decode` (Ring 2) | **stable** — [core-tests/net/url](https://github.com/verum-lang/verum/tree/main/core-tests/net/url) |
| Tipi HTTP | `core.net.http` | `Method`, `StatusCode`, `Version`, `Headers`, `Request`, `Response`, `Cookie`, `HttpUrl`, `HttpClient`, `HttpHandler` | **partial** — [core-tests/net/http](https://github.com/verum-lang/verum/tree/main/core-tests/net/http) |
| Client HTTP/1.1 | `core.net.http1_client` | `Http1Client` che implementa `HttpClient` su TCP e TLS 1.3 | **partial** — [core-tests/net/http1_client](https://github.com/verum-lang/verum/tree/main/core-tests/net/http1_client) |
| Parser HTTP/1.1 | `core.net.http_parser` | `HttpParser` incrementale zero-copy, `HeaderView`, `ChunkedDecoder` | **partial** — [core-tests/net/http_parser](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_parser) |
| Trasporto TLS | `core.net.tls` | `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` su TLS 1.3 in puro Verum | **partial** — [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| Motore TLS 1.3 | [`core.net.tls13`](/it/docs/stdlib/net/tls/) | Livello record RFC 8446 in puro Verum, key schedule, handshake `ClientSm`/`ServerSm` e sessioni a stato tipizzato `TlsClient`/`TlsServer` | **partial** — [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| WebSocket | `core.net.websocket` | `WsFrame` RFC 6455, `WsOpcode`, `CloseCode`, `encode`/`decode`, derivazione chiave dell'handshake | **partial** — [core-tests/net/websocket](https://github.com/verum-lang/verum/tree/main/core-tests/net/websocket) |
| HTTP/2 | [`core.net.http2`](/it/docs/stdlib/http2) | Frame RFC 7540 / 9113, HPACK (RFC 7541), FSM degli stream, impostazioni | **partial** — [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| QUIC | [`core.net.quic`](/it/docs/stdlib/net/quic/) | Trasporto QUIC v1 in puro Verum (RFC 9000 / 9001 / 9002) | **partial** — [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| HTTP/3 | [`core.net.http3`](/it/docs/stdlib/net/http3/) / `core.net.h3` | HTTP/3 (RFC 9114) e QPACK (RFC 9204) in puro Verum su QUIC | **partial** — [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| Reverse proxy | [`core.net.proxy`](/it/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer`, `RateLimiter` | **partial** — [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| Server Weft | [`core.net.weft`](/it/docs/stdlib/net/weft/overview) | Framework per server HTTP tipizzato, middleware, routing, contropressione, SPIFFE | **partial** — [core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft) |
| Arresto e FD | `core.net.shutdown` | `GracefulShutdown`, `ConnectionGuard`, `listen_fds`, helper per socket activation | **partial** — [core-tests/net/shutdown](https://github.com/verum-lang/verum/tree/main/core-tests/net/shutdown) |
| Blocchi CIDR | `core.net.cidr` | `Cidr`, `CidrSet` per parsing di prefissi IPv4/IPv6, appartenenza e normalizzazione | **stable** — [core-tests/net/cidr](https://github.com/verum-lang/verum/tree/main/core-tests/net/cidr) |
| Cache HTTP | `core.net.http_cache` | RFC 9111 `CacheControl`, `current_age`, `freshness_lifetime_sec`, `decide` | **stable** — [core-tests/net/http_cache](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_cache) |
| Intervalli HTTP | `core.net.http_range` | RFC 9110 `parse_range_header`, `resolve_and_merge`, `encode_content_range` | **stable** — [core-tests/net/http_range](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_range) |
| Negoziazione contenuti | `core.net.content_negotiation` | `parse_accept`, `parse_accept_encoding`, `select_best_media`, `select_best_coding` | **partial** — [core-tests/net/content_negotiation](https://github.com/verum-lang/verum/tree/main/core-tests/net/content_negotiation) |
| Header Link | `core.net.link_header` | RFC 8288 `LinkEntry`, `parse`, `find_rel`, `format_link_header` | **partial** — [core-tests/net/link_header](https://github.com/verum-lang/verum/tree/main/core-tests/net/link_header) |
| Template URI | `core.net.uri_template` | RFC 6570 `UriTemplate.parse`, `expand`, `TemplateValue` | **stable** — [core-tests/net/uri_template](https://github.com/verum-lang/verum/tree/main/core-tests/net/uri_template) |
| IPv6 canonico | `core.net.ipv6_canonical` | RFC 5952 `format_ipv6`, `canonicalize`, `equal_addresses` | **partial** — [core-tests/net/ipv6_canonical](https://github.com/verum-lang/verum/tree/main/core-tests/net/ipv6_canonical) |

Due moduli interni aggiuntivi (`public(in core.net)`) supportano i trasporti e i codec sopra elencati senza ampliare l'API esterna: `core.net.header_huffman` implementa il codificatore/decodificatore Huffman condiviso RFC 7541 §5.2 usato sia da HTTP/2 HPACK sia da HTTP/3 QPACK, e `core.net.readiness` fornisce la future non bloccante `AsyncIoReady` per la disponibilità dei descrittori condivisa dai trasporti socket.

## Avvio rapido {#quick-start}

Analizza un endpoint IPv4 e un URL RFC 3986 con zero I/O di rete (sia `core.net.addr` sia `core.net.url` operano al di sotto del livello socket):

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

## Scegliere il livello giusto {#choosing-the-right-layer}

| Esigenza | Moduli principali | Tipi e punti di ingresso chiave |
|---|---|---|
| Parsing di IP, CIDR o URL (senza I/O) | `core.net.addr`, `core.net.cidr`, `core.net.url` | `IpAddr`, `SocketAddr`, `Cidr`, `Url`, `UriTemplate` |
| Socket grezzi TCP, UDP o di dominio Unix | `core.net.tcp`, `core.net.udp`, `core.net.unix` | `TcpStream`, `TcpListener`, `UdpSocket`, `UnixStream` |
| Trasporto TCP cifrato (TLS 1.3) | `core.net.tls` (motore: [`core.net.tls13`](/it/docs/stdlib/net/tls/)) | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` |
| Client HTTP/1.1 o HTTP/3 in uscita | `core.net.http1_client`, [`core.net.http3`](/it/docs/stdlib/net/http3/) | `Http1Client`, `Http3Client`, `Request`, `Response` |
| Server HTTP di produzione e middleware | [`core.net.weft`](/it/docs/stdlib/net/weft/overview) | `Router`, `Handler`, `ServiceBuilder`, layer di contropressione e SPIFFE |
| Bilanciamento del carico, health check, resilienza | [`core.net.proxy`](/it/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer` |
| Driver personalizzati per protocolli wire | [`core.net.http2`](/it/docs/stdlib/http2), [`core.net.quic`](/it/docs/stdlib/net/quic/), `core.net.h3`, `core.net.websocket` | Codec HPACK/QPACK, trasporto QUIC v1, `WsFrame` |

## Indirizzi e URL (`addr`, `resolve`, `url`) {#addresses-and-urls-addr-resolve-url}

`core.net.addr` risiede nel Ring 1 senza dipendenza dal DNS, così i livelli
inferiori (marshalling dei socket di sistema, corrispondenza SAN X.509) possono
costruire e ispezionare valori IP senza introdurre I/O di rete. La risoluzione
degli hostname tramite `ToSocketAddrs` risiede separatamente in
`core.net.resolve`.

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

    // Associa la porta 0 per lasciare che il SO scelga una porta effimera; with_port preserva
    // flowinfo e scope_id IPv6 quando applicato a un SocketAddr IPv6.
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

`core.net.url.Url.parse` restituisce `Maybe.None` da `host()` per URL privi di
authority, espone il proprio schema in minuscolo tramite `scheme()` e
restituisce `Maybe.None` da `port()` quando l'URL omette una porta esplicita.
Monta `Url` da `core.net` per il tipo URL generale RFC 3986 e `HttpUrl` per il
tipo URL del client HTTP.

## TCP (`core.net.tcp`) {#tcp-core-net-tcp}

`TcpListener` e `TcpStream` sono tipi affini: spostare un handle trasferisce la
proprietà e rilasciare il proprietario chiude il descrittore di file.

```verum
mount core.net.tcp.{TcpListener, TcpStream, Shutdown};
mount core.io.protocols.{Read, Write};
mount core.io.{IoError};

fn echo_once() -> Result<(), IoError> {
    let listener = TcpListener.bind("127.0.0.1:0")?;
    let local = listener.local_addr()?;

    // Connessione con una deadline monotonica condivisa tra tutti gli endpoint candidati.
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

### Timeout di connessione TCP e proprietà del socket {#tcp-connection-timeout-and-socket-ownership}

- `TcpStream.connect_timeout(address, timeout_ms)` accetta qualsiasi endpoint
  `ToSocketAddrs` e un timeout positivo in millisecondi. Le connessioni candidate
  condividono un unico budget monotonico. Anche la risoluzione sincrona dei nomi
  consuma il budget e può restituire dopo la deadline. Una chiamata riuscita
  restituisce un flusso bloccante che supporta `Read` e `Write`.
- `TcpStream.connect_async(address)` e
  `TcpListener.accept_async()` / `incoming_async()` espongono la superficie
  asincrona non bloccante; `TcpListener.incoming()` restituisce un iteratore `Incoming`
  (che implementa sia `Iterator` sia `IntoIterator` per cicli diretti `for conn in listener.incoming()`);
  `TcpStream.read_async(&mut bytes)` e
  `write_all_bytes(&bytes)` operano con `List<Byte>` e `&[Byte]`.
- `set_read_timeout` e `set_write_timeout` influenzano una direzione alla volta.
  Passa `Maybe.None` per rimuovere tale timeout. Su Windows il timeout deve
  rientrare in un valore in millisecondi senza segno a 32 bit.
- Su Linux e macOS, `TcpStream.try_clone()` restituisce un secondo handle
  chiudibile indipendentemente allo stesso endpoint. Su Windows, `try_clone()`
  restituisce un `IoError` di tipo `Unsupported`.
- `as_raw_fd()` prende in prestito il `FileDesc` sottostante. Duplicalo prima
  di cedere la proprietà a un altro sottosistema.

## UDP (`core.net.udp`) {#udp-core-net-udp}

`UdpSocket` è un handle di socket affine per datagrammi senza connessione
(`recv_from`/`send_to`) o connessi (`connect`/`recv`/`send`), con controlli
multicast e per classe di traffico.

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

Per la classificazione del traffico UDP, `set_ip_tos` e `set_ipv6_tclass`
richiedono una classe di traffico in uscita, mentre `set_ip_recvtos` e
`set_ipv6_recvtclass` richiedono dati ausiliari per i datagrammi in ingresso.
Ispeziona sempre il `Result` restituito: un provider di socket può rifiutare
un'opzione, e una chiamata riuscita da sola non dimostra quale classe di
traffico abbia osservato un peer. I ricevitori multicast configurano
l'appartenenza ai gruppi con `join_multicast_v4` / `leave_multicast_v4`,
`set_multicast_ttl_v4` e `set_multicast_loop_v4`. Come `TcpStream`,
`UdpSocket.try_clone()` duplica l'handle su Linux e macOS e restituisce
`Unsupported` su Windows.

## DNS (`core.net.dns`) {#dns-core-net-dns}

`core.net.dns` implementa il protocollo wire RFC 1035 su UDP con ripiego su TCP
per risposte troncate e attraversamento limitato dei puntatori di compressione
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
        // DnsRecordEntry ha campi pubblici `record: DnsRecord` e `ttl: Int`.
        // record_type() restituisce un Text di proprietà mnemonico ("A", "AAAA", "MX", ...).
        let kind = entry.record.record_type();
        print(f"MX record ({kind}, ttl={entry.ttl})");
    }
    Result.Ok(())
}
```

`DnsRecord.record_type()` restituisce un `Text` di proprietà contenente il
mnemonico del record (`A`, `AAAA`, `CNAME`, `NS`, `PTR`, `MX`, `TXT`, `SRV`,
`SOA`), quindi l'etichetta rimane valida anche dopo che il record esce dallo
scope. I punti di ingresso asincroni sono `lookup_host_async`,
`lookup_addr_async` e `resolve_async`.

## Tipi HTTP e client HTTP/1.1 (`http`, `http1_client`) {#http-types-and-http-1-1-client-http-http1client}

`core.net.http` definisce tipi HTTP neutrali rispetto al protocollo (`Method`,
`StatusCode`, `Version`, `Headers`, `Request`, `Response`, `Cookie`,
`SameSite`, `HttpUrl`, `ClientConfig`, `HttpPoolConfig`, `HttpClient`,
`HttpHandler`). `core.net.http1_client.Http1Client` implementa `HttpClient` su
TCP e TLS 1.3 in puro Verum.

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

- Un trasporto HTTP che implementa `core.net.http.HttpClient` può consumare una
  richiesta con `request.into_parts()`, producendo
  `(Method, Text, Version, Headers, Maybe<List<Byte>>)`. `Maybe.None` e
  `Maybe.Some([])` restano distinguibili.
- Clonare un `Cookie` preserva la sua policy `SameSite` opzionale. Un cookie
  privo di policy omette l'attributo da `to_set_cookie_header()`;
  `SameSite.None`, `SameSite.Lax` e `SameSite.Strict` emettono i rispettivi
  attributi `SameSite=`.

## Trasporto TLS {#tls-transport}

`core.net.tls` implementa il trasporto TLS 1.3 in puro Verum sopra
[`core.net.tls13`](/it/docs/stdlib/net/tls/) (RFC 8446), senza richiedere una
libreria TLS C esterna né un provider TLS host separato. `SystemCerts.load()`
carica i certificati radice attendibili da `SSL_CERT_FILE` (quando impostata e
leggibile) e dai bundle PEM canonici del sistema operativo su macOS, Linux,
Windows e FreeBSD.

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

- `TlsStream.connect(tcp, server_name, &config)` consuma un `TcpStream`
  connesso, un hostname SNI e un `TlsConfig` client.
- `TlsStream.accept(tcp, &config)` esegue l'handshake server usando una
  configurazione `TlsConfig.server().with_identity(cert, key)`.
  `TlsConfig.is_server()` segnala il ruolo configurato.
- Per comodità nella connessione o accettazione diretta, `TlsConnector`
  (`from_config`, `connect(host, port)`) e `TlsAcceptor`
  (`new(cert, key)`, `accept(tcp)`) avvolgono `TlsConfig`.
- Un `TlsStream` stabilito espone `local_addr()`, `set_read_timeout()`,
  `alpn_protocol()`, `negotiated_version()`, `peer_certificate()`,
  `peer_cert_hash_sha256()`, `export_keying_material(...)` e l'offload TLS
  del kernel Linux tramite `enable_ktls(&mut self)`.
- Gli adattatori MySQL e PostgreSQL passano all'I/O cifrato solo dopo che
  l'handshake ha successo. `Server.serve_tls` di Weft accetta connessioni TCP
  ed esegue l'handshake server TLS 1.3 in puro Verum prima di invocare HTTP.

## Flussi di dominio Unix e passaggio di descrittori (`core.net.unix`) {#unix-domain-streams-and-descriptor-passing-core-net-unix}

Su Linux e macOS, `UnixListener` e `UnixStream` forniscono flussi IPC locali
con query delle credenziali del peer dal kernel e trasferimento di descrittori
di file `SCM_RIGHTS`.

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

- Rimuovi il percorso di un socket su filesystem dopo aver chiuso
  `UnixListener` se devi riutilizzare quel percorso.
- `UnixStream.read_async(&mut bytes).await` aggiunge i byte letti a una
  `List<Byte>` con capacità riservata e restituisce il numero di byte aggiunti.
  Dopo che il peer chiama `shutdown(ShutdownKind.Write)`, la lettura restituisce
  `0` una volta svuotati i byte bufferizzati.
- `stream.peer_cred()` interroga il kernel e restituisce un
  `PeerCred { pid: Int32, uid: UInt32, gid: UInt32 }`. Un `pid` negativo indica
  un processo sconosciuto. Affidati sempre a `peer_cred()` per i controlli di
  identità anziché a record `PeerCred` costruiti dall'applicazione.

### Passaggio di descrittori di file (`SCM_RIGHTS`) {#passing-file-descriptors-scmrights}

`send_fds` e `recv_fds` in `core.net.unix` puntano a Linux e macOS little-endian
a 64 bit e restituiscono `Result<Int, FdPassingError>` usando
`core.sys.common.FileDesc`. Fornisci una slice di byte non vuota; ciascuna
chiamata gestisce fino a 4096 byte e 253 descrittori.

- `stream.send_fds(buf, fds)` prende in prestito `&[Byte]` e `&[FileDesc]`; il
  mittente conserva la proprietà. Dopo una scrittura parziale positiva, invia i
  restanti byte di payload senza ripetere i descrittori.
- `stream.recv_fds(buf, fds)` scrive in `&mut [Byte]` e accoda i descrittori
  ricevuti a `&mut List<FileDesc>`. Il chiamante possiede ciascun descrittore
  ricevuto e deve chiuderlo esattamente una volta. `Result.Ok(0)` indica la
  fine del flusso.
- Linux imposta close-on-exec atomicamente al momento dell'installazione dei
  descrittori ricevuti. Su macOS, `recv_fds` imposta close-on-exec dopo la
  ricezione; serializza le chiamate con `fork`/`exec` in modo che i processi
  figli non possano ereditare descrittori in quella finestra. In caso di errore
  di ricezione, i descrittori recuperati vengono chiusi e le voci esistenti in
  `fds` restano intatte, sebbene il socket possa aver consumato byte di payload.

| Variante `FdPassingError` | Significato |
| --- | --- |
| `Os(code)` | Una chiamata di sistema è fallita con l'`errno` della piattaforma. |
| `Malformed(message)` | Input o dati di controllo non validi, inclusa una slice di byte vuota o troppi descrittori. |
| `ControlBufferTooSmall { need, have }` | Spazio del buffer ausiliario richiesto e disponibile in byte; in caso di troncamento `need` può essere un limite inferiore. |
| `NotImplemented(message)` | La piattaforma target non supporta il passaggio di descrittori. |

:::note{title="Verifica della piattaforma"}
I controlli su socket dal vivo coprono il trasferimento di descrittori tramite
l'interprete macOS impacchettato. L'esecuzione su Linux e i binari AOT nativi
restano non verificati per `SCM_RIGHTS`.
:::

## Framing WebSocket (`core.net.websocket`) {#websocket-framing-core-net-websocket}

`core.net.websocket` implementa il framing wire RFC 6455 e la derivazione della
chiave dell'handshake di apertura senza accoppiamento a un ciclo di socket
specifico.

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

## Listener ereditati e arresto controllato (`core.net.shutdown`) {#inherited-listeners-and-graceful-shutdown-core-net-shutdown}

`core.net.shutdown` fornisce `GracefulShutdown` + `ConnectionGuard` affine per
tracciare le connessioni attive rispetto a un `CancellationToken`, oltre
all'attivazione di socket in stile systemd su Linux e macOS.

- Chiama `listen_fds()` una sola volta all'avvio prima di riutilizzare
  descrittori o generare thread. Verifica `LISTEN_PID` rispetto al processo
  corrente e analizza un `LISTEN_FDS` decimale positivo (verificando
  `LISTEN_PIDFDID` su Linux quando fornito), marcando ciascun descrittore
  annunciato a partire da fd 3 come close-on-exec.
- Chiama `listen_fd(index)` (in base zero) per recuperare ciascun descrittore
  prima di chiuderne alcuno. L'ambiente viene conservato in modo che ricerche
  ripetute restituiscano lo stesso descrittore.
- Usa `tcp_listener_from_raw_fd(fd)` o `unix_listener_from_raw_fd(fd)`
  all'interno di un blocco `unsafe` solo quando possiedi esclusivamente `fd` e
  impedisci chiusure o sostituzioni concorrenti. Ogni funzione convalida la
  famiglia di socket, il tipo di flusso e lo stato di ascolto e abilita
  close-on-exec. In caso di `Result.Err(IoError)`, il chiamante conserva la
  proprietà di `fd`. I percorsi dei listener Unix devono essere UTF-8 validi.
  Le piattaforme non supportate restituiscono un errore di operazione non
  supportata.

## Moduli helper RFC {#rfc-helper-modules}

`core.net` fornisce parser RFC autonomi e disciplinati nell'allocazione e
motori decisionali utilizzabili in client, server, CDN e reverse proxy:

| Modulo | RFC | API chiave |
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
    // 1. Appartenenza CIDR
    let mut allow = CidrSet.new();
    let _ = allow.add_text(&"10.0.0.0/8");
    assert(allow.contains(&IpAddr.v4(10, 42, 0, 1)));

    // 2. Risoluzione HTTP Range (RFC 9110 §14)
    if let Result.Ok(rs) = parse_range_header(&"bytes=0-99, 50-199") {
        if let Result.Ok(merged) = resolve_and_merge(&rs, 1000_u64) {
            let hdr = encode_content_range(&merged[0], 1000_u64);
            assert_eq(hdr, "bytes 0-199/1000");
        }
    }

    // 3. Negoziazione dei contenuti
    let prefs = parse_accept(&"text/html;q=0.8, application/json;q=1.0");
    let offers: List<Text> = ["text/html", "application/json"];
    assert_eq(select_best_media(&prefs, &offers), Maybe.Some("application/json"));

    // 4. Direttive Cache-Control
    let cc = parse_cache_control(&"public, max-age=60, stale-while-revalidate=30");
    assert_eq(cc.max_age, Maybe.Some(60_u64));

    // 5. Parser incrementale delle richieste HTTP/1.1
    let mut parser = HttpParser.request();
    let raw = b"GET /health HTTP/1.1\r\nHost: example.com\r\n\r\n";
    if parser.feed(raw) is ParseProgress.Done { .. } {
        assert_eq(parser.path(raw), b"/health");
    }

    // 6. Header Link (RFC 8288), template URI (RFC 6570), IPv6 canonico (RFC 5952)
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

## Voci correlate {#see-also}

- **[`core.net.tls13`](/it/docs/stdlib/net/tls/)** — motore di protocollo TLS 1.3 in puro Verum (RFC 8446).
- **[`core.net.quic`](/it/docs/stdlib/net/quic/)** — trasporto QUIC v1 in puro Verum (RFC 9000 / 9001 / 9002).
- **[`core.net.http3` / `core.net.h3`](/it/docs/stdlib/net/http3/)** — HTTP/3 e QPACK in puro Verum (RFC 9114 / 9204).
- **[`core.net.http2`](/it/docs/stdlib/http2)** — framing HTTP/2 in puro Verum, HPACK e macchina a stati degli stream.
- **[`core.net.proxy`](/it/docs/stdlib/proxy)** — pool upstream, health check, bilanciatore di carico, circuit breaker, retry e primitive di limitazione della frequenza.
- **[`core.net.weft`](/it/docs/stdlib/net/weft/overview)** — framework per server HTTP tipizzato e reverse proxy.
- **[`core.io`](/it/docs/stdlib/io)** — protocolli `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[`core.async`](/it/docs/stdlib/async)** — esecutore e concorrenza strutturata alla base dell'I/O di rete.
- **[`core.sys`](/it/docs/stdlib/sys)** — syscall V-LLSI sottostanti allo stack di rete.
- **[`core.encoding`](/it/docs/stdlib/encoding)** — JSON, CBOR, MessagePack, Base64, Base32, hex, PEM, varint, DER.
- **[Primitive di autenticazione `core.security`](/it/docs/stdlib/security/auth-primitives)** — JWT, COSE, TOTP, hashing delle password, token CSPRNG, HPKE, Merkle.
