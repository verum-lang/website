---
sidebar_position: 1
title: net
description: TCP, UDP, sockets de domaine Unix, DNS, HTTP/1.1, HTTP/2, HTTP/3, QUIC, TLS 1.3, WebSocket et assistants réseau RFC.
status: partial
status_detail: "Les réexportations du chapeau, URL, CIDR, cache HTTP, plages HTTP, modèles d’URI et certains modules feuilles HTTP/2, HTTP/3, QUIC et TLS 1.3 sont stables sous l’interpréteur ; TCP, UDP, Unix, DNS, résolution, HTTP, client HTTP/1.1, HTTP/2, HTTP/3, QUIC, TLS 1.3 (y compris les machines à états de poignée de main client/serveur et les sessions à état typé), WebSocket, mandataire inverse, Weft (chapeau plus H3/TLS et suites par sous-module), arrêt et négociation de contenu disposent d’une couverture partielle dans l’interpréteur en attente d’une parité complète inter-niveaux et sur sockets réels."
locale: "fr"
canonicalId: "stdlib/net"
canonicalSha256: "13000d403518059b"
slug: "/fr/docs/stdlib/net"
---

# `core.net` — Réseau {#core-net-networking}

`core.net` est le sous-système réseau de domaine de Verum (**Anneau 5 — domain** dans `core/rings.toml`, avec des valeurs d’adresse pures dans `core.net.addr` à l’**Anneau 1 — platform** et des valeurs d’URL dans `core.net.url` à l’**Anneau 2 — data**). Il fournit des sockets de transport synchrones et asynchrones, un résolveur DNS en pur Verum, des piles protocolaires TLS 1.3 / QUIC / HTTP/2 / HTTP/3 en pur Verum, un client HTTP/1.1, le cadrage WebSocket, des sockets de domaine Unix avec passage de descripteurs et des analyseurs utilitaires RFC.

Les API réseau ciblent directement l’interface système V-LLSI de Verum. Les gestionnaires de l’interpréteur hôte peuvent déléguer via l’environnement d’exécution de la plateforme hôte ; le code réseau AOT généré doit respecter la frontière stricte sans libc de la cible (appels système directs sous Linux et FreeBSD, `libSystem.B.dylib` sous macOS, ABI système `kernel32.dll`/`ntdll.dll`/Winsock sous Windows). Les deux chemins implémentent la même sémantique d’API. Voir les [exigences de dépendance hôte et AOT](/fr/docs/architecture/no-libc-architecture).

## Répertoire des sous-modules {#submodule-directory}

Importez les types courants directement depuis `core.net` ou depuis les sous-modules dédiés ci-dessous.

| Module | Chemin d’import | Rôle | Conformité |
| --- | --- | --- | --- |
| Chapeau | `core.net` / `core.net.prelude` | Réexportations des types principaux d’adresse, socket, DNS, HTTP et TLS | **stable** — [core-tests/net/mod](https://github.com/verum-lang/verum/tree/main/core-tests/net/mod) |
| Adresses | `core.net.addr` | `IpAddr`, `Ipv4Addr`, `Ipv6Addr`, `SocketAddr`, `SocketAddrV4`, `SocketAddrV6`, `AddrParseError` (Anneau 1) | **partial** — [core-tests/net/addr](https://github.com/verum-lang/verum/tree/main/core-tests/net/addr) |
| Résolution | `core.net.resolve` | Protocole `ToSocketAddrs` reliant les littéraux numériques aux noms d’hôtes DNS | **partial** — [core-tests/net/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/net/resolve) |
| TCP | `core.net.tcp` | `TcpStream`, `TcpListener`, `Incoming`, `Shutdown` (synchrone + asynchrone) | **partial** — [core-tests/net/tcp](https://github.com/verum-lang/verum/tree/main/core-tests/net/tcp) |
| UDP | `core.net.udp` | Datagrammes `UdpSocket`, multidiffusion, options de classe de trafic (synchrone + asynchrone) | **partial** — [core-tests/net/udp](https://github.com/verum-lang/verum/tree/main/core-tests/net/udp) |
| Sockets Unix | `core.net.unix` | `UnixStream`, `UnixListener`, `PeerCred`, `ShutdownKind`, passage de descripteurs `SCM_RIGHTS` | **partial** — [core-tests/net/unix](https://github.com/verum-lang/verum/tree/main/core-tests/net/unix) |
| DNS | `core.net.dns` | Résolveur filaire RFC 1035 (`Resolver`, `lookup_host`, `lookup_addr`, `DnsRecord`, `DnsError`) | **partial** — [core-tests/net/dns](https://github.com/verum-lang/verum/tree/main/core-tests/net/dns) |
| URL | `core.net.url` | `Url` RFC 3986 générale, `UrlError`, `percent_encode`, `percent_decode` (Anneau 2) | **stable** — [core-tests/net/url](https://github.com/verum-lang/verum/tree/main/core-tests/net/url) |
| Types HTTP | `core.net.http` | `Method`, `StatusCode`, `Version`, `Headers`, `Request`, `Response`, `Cookie`, `HttpUrl`, `HttpClient`, `HttpHandler` | **partial** — [core-tests/net/http](https://github.com/verum-lang/verum/tree/main/core-tests/net/http) |
| Client HTTP/1.1 | `core.net.http1_client` | `Http1Client` implémentant `HttpClient` sur TCP et TLS 1.3 | **partial** — [core-tests/net/http1_client](https://github.com/verum-lang/verum/tree/main/core-tests/net/http1_client) |
| Analyseur HTTP/1.1 | `core.net.http_parser` | `HttpParser` incrémental sans copie, `HeaderView`, `ChunkedDecoder` | **partial** — [core-tests/net/http_parser](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_parser) |
| Transport TLS | `core.net.tls` | `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` sur TLS 1.3 en pur Verum | **partial** — [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| Moteur TLS 1.3 | [`core.net.tls13`](/fr/docs/stdlib/net/tls/) | Couche d’enregistrements RFC 8446, calendrier de clés, poignées de main `ClientSm`/`ServerSm` et sessions à état typé `TlsClient`/`TlsServer` en pur Verum | **partial** — [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| WebSocket | `core.net.websocket` | `WsFrame`, `WsOpcode`, `CloseCode`, `encode`/`decode`, dérivation de clé de poignée de main RFC 6455 | **partial** — [core-tests/net/websocket](https://github.com/verum-lang/verum/tree/main/core-tests/net/websocket) |
| HTTP/2 | [`core.net.http2`](/fr/docs/stdlib/http2) | Trames RFC 7540 / 9113, HPACK (RFC 7541), automate de flux, réglages | **partial** — [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| QUIC | [`core.net.quic`](/fr/docs/stdlib/net/quic/) | Transport QUIC v1 en pur Verum (RFC 9000 / 9001 / 9002) | **partial** — [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| HTTP/3 | [`core.net.http3`](/fr/docs/stdlib/net/http3/) / `core.net.h3` | HTTP/3 (RFC 9114) et QPACK (RFC 9204) en pur Verum sur QUIC | **partial** — [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| Mandataire inverse | [`core.net.proxy`](/fr/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer`, `RateLimiter` | **partial** — [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| Serveur Weft | [`core.net.weft`](/fr/docs/stdlib/net/weft/overview) | Framework de serveur HTTP typé, intergiciels, routage, contre-pression, SPIFFE | **partial** — [core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft) |
| Arrêt et FD | `core.net.shutdown` | `GracefulShutdown`, `ConnectionGuard`, `listen_fds`, assistants d’activation de sockets | **partial** — [core-tests/net/shutdown](https://github.com/verum-lang/verum/tree/main/core-tests/net/shutdown) |
| Blocs CIDR | `core.net.cidr` | `Cidr`, `CidrSet` analyse de préfixes IPv4/IPv6, appartenance et normalisation | **stable** — [core-tests/net/cidr](https://github.com/verum-lang/verum/tree/main/core-tests/net/cidr) |
| Cache HTTP | `core.net.http_cache` | `CacheControl` RFC 9111, `current_age`, `freshness_lifetime_sec`, `decide` | **stable** — [core-tests/net/http_cache](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_cache) |
| Plages HTTP | `core.net.http_range` | `parse_range_header` RFC 9110, `resolve_and_merge`, `encode_content_range` | **stable** — [core-tests/net/http_range](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_range) |
| Négociation de contenu | `core.net.content_negotiation` | `parse_accept`, `parse_accept_encoding`, `select_best_media`, `select_best_coding` | **partial** — [core-tests/net/content_negotiation](https://github.com/verum-lang/verum/tree/main/core-tests/net/content_negotiation) |
| En-têtes Link | `core.net.link_header` | `LinkEntry` RFC 8288, `parse`, `find_rel`, `format_link_header` | **partial** — [core-tests/net/link_header](https://github.com/verum-lang/verum/tree/main/core-tests/net/link_header) |
| Modèles d’URI | `core.net.uri_template` | `UriTemplate.parse` RFC 6570, `expand`, `TemplateValue` | **stable** — [core-tests/net/uri_template](https://github.com/verum-lang/verum/tree/main/core-tests/net/uri_template) |
| IPv6 canonique | `core.net.ipv6_canonical` | `format_ipv6` RFC 5952, `canonicalize`, `equal_addresses` | **partial** — [core-tests/net/ipv6_canonical](https://github.com/verum-lang/verum/tree/main/core-tests/net/ipv6_canonical) |

Deux modules internes supplémentaires (`public(in core.net)`) soutiennent les transports et codecs ci-dessus sans élargir l’API externe. `core.net.header_huffman` implémente l’encodeur/décodeur de Huffman RFC 7541 §5.2 partagé par HPACK (HTTP/2) et QPACK (HTTP/3), et `core.net.readiness` fournit la future non bloquante de disponibilité de descripteur `AsyncIoReady` partagée par les transports par sockets.

## Démarrage rapide {#quick-start}

Analysez un point de terminaison IPv4 et une URL RFC 3986 sans aucune E/S réseau (`core.net.addr` et `core.net.url` se situent tous deux sous la couche socket) :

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

## Choisir la bonne couche {#choosing-the-right-layer}

| Besoin | Module(s) principal(aux) | Types clés et points d’entrée |
|---|---|---|
| Analyser des IP, CIDR ou URL (sans E/S) | `core.net.addr`, `core.net.cidr`, `core.net.url` | `IpAddr`, `SocketAddr`, `Cidr`, `Url`, `UriTemplate` |
| Sockets TCP, UDP ou de domaine Unix bruts | `core.net.tcp`, `core.net.udp`, `core.net.unix` | `TcpStream`, `TcpListener`, `UdpSocket`, `UnixStream` |
| Transport TCP chiffré (TLS 1.3) | `core.net.tls` (moteur : [`core.net.tls13`](/fr/docs/stdlib/net/tls/)) | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` |
| Client HTTP/1.1 ou HTTP/3 sortant | `core.net.http1_client`, [`core.net.http3`](/fr/docs/stdlib/net/http3/) | `Http1Client`, `Http3Client`, `Request`, `Response` |
| Serveur HTTP de production et intergiciels | [`core.net.weft`](/fr/docs/stdlib/net/weft/overview) | `Router`, `Handler`, `ServiceBuilder`, couches de contre-pression et SPIFFE |
| Équilibrage de charge, contrôles d’état, résilience | [`core.net.proxy`](/fr/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer` |
| Pilotes de protocoles filaires personnalisés | [`core.net.http2`](/fr/docs/stdlib/http2), [`core.net.quic`](/fr/docs/stdlib/net/quic/), `core.net.h3`, `core.net.websocket` | Codecs HPACK/QPACK, transport QUIC v1, `WsFrame` |

## Adresses et URL (`addr`, `resolve`, `url`) {#addresses-and-urls-addr-resolve-url}

`core.net.addr` réside à l’Anneau 1 sans dépendance au DNS afin que les couches inférieures (sérialisation des sockets système, correspondance SAN X.509) puissent construire et inspecter des valeurs IP sans tirer les E/S réseau. La résolution de noms d’hôtes via `ToSocketAddrs` réside séparément dans `core.net.resolve`.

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

    // Lier le port 0 pour laisser le système choisir un port éphémère ; with_port préserve
    // flowinfo et scope_id lorsqu’il est appliqué à un SocketAddr IPv6.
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

`core.net.url.Url.parse` renvoie `Maybe.None` depuis `host()` pour les URL sans autorité, expose son schéma en minuscules via `scheme()` et renvoie `Maybe.None` depuis `port()` lorsque l’URL omet un port explicite. Importez `Url` depuis `core.net` pour le type d’URL général RFC 3986 et `HttpUrl` pour le type d’URL du client HTTP.

## TCP (`core.net.tcp`) {#tcp-core-net-tcp}

`TcpListener` et `TcpStream` sont des types affines : déplacer un descripteur transfère la possession, et détruire le propriétaire ferme le descripteur de fichier.

```verum
mount core.net.tcp.{TcpListener, TcpStream, Shutdown};
mount core.io.protocols.{Read, Write};
mount core.io.{IoError};

fn echo_once() -> Result<(), IoError> {
    let listener = TcpListener.bind("127.0.0.1:0")?;
    let local = listener.local_addr()?;

    // Connexion avec une échéance monotone partagée sur tous les points d’accès candidats.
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

### Délai de connexion TCP et possession du socket {#tcp-connection-timeout-and-socket-ownership}

- `TcpStream.connect_timeout(address, timeout_ms)` accepte n’importe quel point d’accès `ToSocketAddrs` et un délai positif en millisecondes. Les connexions candidates partagent un unique budget monotone. La résolution de noms synchrone consomme également ce budget et peut rendre la main après l’échéance. Un appel réussi renvoie un flux bloquant prenant en charge `Read` et `Write`.
- `TcpStream.connect_async(address)` et `TcpListener.accept_async()` / `incoming_async()` exposent la surface asynchrone non bloquante ; `TcpListener.incoming()` renvoie un itérateur `Incoming` (implémentant à la fois `Iterator` et `IntoIterator` pour des boucles `for conn in listener.incoming()` directes) ; `TcpStream.read_async(&mut bytes)` et `write_all_bytes(&bytes)` fonctionnent avec `List<Byte>` et `&[Byte]`.
- `set_read_timeout` et `set_write_timeout` n’affectent qu’une direction à la fois. Passez `Maybe.None` pour effacer ce délai. Sous Windows, le délai doit tenir dans une valeur non signée sur 32 bits en millisecondes.
- Sous Linux et macOS, `TcpStream.try_clone()` renvoie un second descripteur fermable indépendamment vers le même point d’accès. Sous Windows, `try_clone()` renvoie une `IoError` de genre `Unsupported`.
- `as_raw_fd()` emprunte le `FileDesc` sous-jacent. Dupliquez-le avant d’en transférer la possession à un autre sous-système.

## UDP (`core.net.udp`) {#udp-core-net-udp}

`UdpSocket` est un descripteur de socket affine pour les datagrammes sans connexion (`recv_from`/`send_to`) ou connectés (`connect`/`recv`/`send`), avec contrôles de multidiffusion et de classe de trafic.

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

Pour la classification de trafic UDP, `set_ip_tos` et `set_ipv6_tclass` demandent une classe de trafic sortante, tandis que `set_ip_recvtos` et `set_ipv6_recvtclass` demandent les données auxiliaires pour les datagrammes entrants. Inspectez toujours le `Result` renvoyé : un fournisseur de socket peut refuser une option, et un appel réussi seul ne prouve pas quelle classe de trafic un pair a observée. Les récepteurs de multidiffusion configurent l’appartenance de groupe avec `join_multicast_v4` / `leave_multicast_v4`, `set_multicast_ttl_v4` et `set_multicast_loop_v4`. Comme `TcpStream`, `UdpSocket.try_clone()` duplique le descripteur sous Linux et macOS et renvoie `Unsupported` sous Windows.

## DNS (`core.net.dns`) {#dns-core-net-dns}

`core.net.dns` implémente le protocole filaire RFC 1035 sur UDP avec repli TCP pour les réponses tronquées et suivi borné des pointeurs de compression (`DNS_MAX_POINTER_DEPTH = 16`).

```verum
mount core.net.dns.{lookup_host, Resolver, DnsRecordType, DnsError};
mount core.net.addr.{Ipv4Addr};

fn query_dns() -> Result<(), DnsError> {
    let ips = lookup_host(&"example.com")?;
    for ip in ips.iter() {
        print(f"Adresse : {ip}");
    }

    let resolver = Resolver.new()
        .nameserver_ip(Ipv4Addr.new(1, 1, 1, 1))
        .timeout_ms(3_000)
        .retries(2);

    let entries = resolver.query(&"example.com", DnsRecordType.MX)?;
    for entry in entries.iter() {
        // DnsRecordEntry possède les champs publics `record: DnsRecord` et `ttl: Int`.
        // record_type() renvoie un mnémonique Text possédé ("A", "AAAA", "MX", ...).
        let kind = entry.record.record_type();
        print(f"MX record ({kind}, ttl={entry.ttl})");
    }
    Result.Ok(())
}
```

`DnsRecord.record_type()` renvoie un `Text` possédé contenant le mnémonique d’enregistrement (`A`, `AAAA`, `CNAME`, `NS`, `PTR`, `MX`, `TXT`, `SRV`, `SOA`), de sorte que l’étiquette reste valide après la sortie de portée de l’enregistrement. Les points d’entrée asynchrones sont `lookup_host_async`, `lookup_addr_async` et `resolve_async`.

## Types HTTP et client HTTP/1.1 (`http`, `http1_client`) {#http-types-and-http-1-1-client-http-http1client}

`core.net.http` définit des types HTTP neutres vis-à-vis du protocole (`Method`, `StatusCode`, `Version`, `Headers`, `Request`, `Response`, `Cookie`, `SameSite`, `HttpUrl`, `ClientConfig`, `HttpPoolConfig`, `HttpClient`, `HttpHandler`). `core.net.http1_client.Http1Client` implémente `HttpClient` sur TCP et TLS 1.3 en pur Verum.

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
            f"statut inattendu {resp.status_code().code()}",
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

- Un transport HTTP implémentant `core.net.http.HttpClient` peut consommer une requête avec `request.into_parts()`, produisant `(Method, Text, Version, Headers, Maybe<List<Byte>>)`. `Maybe.None` et `Maybe.Some([])` restent discernables.
- Cloner un `Cookie` préserve sa politique `SameSite` optionnelle. Un cookie sans politique omet l’attribut dans `to_set_cookie_header()` ; `SameSite.None`, `SameSite.Lax` et `SameSite.Strict` émettent leurs attributs `SameSite=` correspondants.

## Transport TLS {#tls-transport}

`core.net.tls` implémente le transport TLS 1.3 en pur Verum par-dessus [`core.net.tls13`](/fr/docs/stdlib/net/tls/) (RFC 8446), sans nécessiter de bibliothèque TLS C externe ni de fournisseur TLS hôte séparé. `SystemCerts.load()` charge les certificats racines de confiance depuis `SSL_CERT_FILE` (lorsqu’il est défini et lisible) et les paquets PEM canoniques du système d’exploitation sous macOS, Linux, Windows et FreeBSD.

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

- `TlsStream.connect(tcp, server_name, &config)` consomme un `TcpStream` connecté, un nom d’hôte SNI et une configuration client `TlsConfig`.
- `TlsStream.accept(tcp, &config)` exécute la poignée de main serveur à l’aide d’une configuration `TlsConfig.server().with_identity(cert, key)`. `TlsConfig.is_server()` indique le rôle configuré.
- Pour plus de commodité lors d’une connexion ou d’une acceptation directe, `TlsConnector` (`from_config`, `connect(host, port)`) et `TlsAcceptor` (`new(cert, key)`, `accept(tcp)`) enveloppent `TlsConfig`.
- Un `TlsStream` établi expose `local_addr()`, `set_read_timeout()`, `alpn_protocol()`, `negotiated_version()`, `peer_certificate()`, `peer_cert_hash_sha256()`, `export_keying_material(...)`, et le déchargement TLS du noyau Linux via `enable_ktls(&mut self)`.
- Les adaptateurs MySQL et PostgreSQL ne basculent vers les E/S chiffrées qu’après la réussite de la poignée de main. `Server.serve_tls` de Weft accepte les connexions TCP et exécute la poignée de main serveur TLS 1.3 en pur Verum avant d’invoquer HTTP.

## Flux de domaine Unix et passage de descripteurs (`core.net.unix`) {#unix-domain-streams-and-descriptor-passing-core-net-unix}

Sous Linux et macOS, `UnixListener` et `UnixStream` fournissent des flux IPC locaux avec requêtes d’identifiants de pair auprès du noyau et transfert de descripteurs de fichiers `SCM_RIGHTS`.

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

- Supprimez le nom de chemin d’un socket du système de fichiers après avoir fermé `UnixListener` si vous devez réutiliser ce chemin.
- `UnixStream.read_async(&mut bytes).await` ajoute les octets lus à une `List<Byte>` de capacité réservée et renvoie le nombre d’octets ajoutés. Après que le pair a appelé `shutdown(ShutdownKind.Write)`, la lecture renvoie `0` une fois les octets en tampon vidés.
- `stream.peer_cred()` interroge le noyau et renvoie un `PeerCred { pid: Int32, uid: UInt32, gid: UInt32 }`. Un `pid` négatif indique un processus inconnu. Appuyez-vous toujours sur `peer_cred()` pour les vérifications d’identité plutôt que sur des enregistrements `PeerCred` construits par l’application.

### Passer des descripteurs de fichiers (`SCM_RIGHTS`) {#passing-file-descriptors-scmrights}

`send_fds` et `recv_fds` dans `core.net.unix` ciblent Linux et macOS 64 bits petit-boutiste et renvoient `Result<Int, FdPassingError>` en utilisant `core.sys.common.FileDesc`. Fournissez une tranche d’octets non vide ; chaque appel traite jusqu’à 4096 octets et 253 descripteurs.

- `stream.send_fds(buf, fds)` emprunte `&[Byte]` et `&[FileDesc]` ; l’émetteur conserve la possession. Après une écriture courte positive, envoyez les octets de charge utile restants sans répéter les descripteurs.
- `stream.recv_fds(buf, fds)` écrit dans `&mut [Byte]` et ajoute les descripteurs reçus à `&mut List<FileDesc>`. L’appelant possède chaque descripteur reçu et doit le fermer exactement une fois. `Result.Ok(0)` indique la fin de flux.
- Linux active `close-on-exec` atomiquement lors de l’installation des descripteurs reçus. Sous macOS, `recv_fds` active `close-on-exec` après réception ; sérialisez les appels avec `fork`/`exec` afin que les processus enfants ne puissent pas hériter de descripteurs dans cette fenêtre. En cas d’erreur de réception, les descripteurs récupérés sont fermés et les entrées existantes de `fds` restent intactes, bien que le socket ait pu consommer des octets de charge utile.

| Variante `FdPassingError` | Signification |
| --- | --- |
| `Os(code)` | Un appel système a échoué avec l’`errno` de la plateforme. |
| `Malformed(message)` | Entrée ou données de contrôle invalides, y compris une tranche d’octets vide ou trop de descripteurs. |
| `ControlBufferTooSmall { need, have }` | Espace tampon auxiliaire requis et disponible en octets ; en cas de troncature, `need` peut être une borne inférieure. |
| `NotImplemented(message)` | La plateforme cible ne prend pas en charge le passage de descripteurs. |

:::note{title="Vérification par plateforme"}
Des contrôles sur sockets réels couvrent le transfert de descripteurs via l’interpréteur macOS empaqueté. L’exécution Linux et les binaires AOT natifs restent non vérifiés pour `SCM_RIGHTS`.
:::

## Cadrage WebSocket (`core.net.websocket`) {#websocket-framing-core-net-websocket}

`core.net.websocket` implémente le cadrage filaire RFC 6455 et la dérivation de clé de poignée de main d’ouverture sans couplage à une boucle de socket particulière.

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
        _ => panic("trame WebSocket complète non masquée attendue"),
    }

    let mut bye: List<Byte> = List.new();
    let close_frame = WsFrame.close(CloseCode.new(CloseCode.NORMAL), &"done");
    encode(&close_frame, Maybe.None, &mut bye);
}
```

## Écouteurs hérités et arrêt gracieux (`core.net.shutdown`) {#inherited-listeners-and-graceful-shutdown-core-net-shutdown}

`core.net.shutdown` fournit `GracefulShutdown` + le type affine `ConnectionGuard` pour suivre les connexions en vol par rapport à un `CancellationToken`, ainsi que l’activation de sockets de style systemd sous Linux et macOS.

- Appelez `listen_fds()` une fois au démarrage avant de réutiliser des descripteurs ou de lancer des threads. Il vérifie `LISTEN_PID` par rapport au processus courant et analyse un `LISTEN_FDS` décimal positif (et vérifie `LISTEN_PIDFDID` sous Linux s’il est fourni), en marquant chaque descripteur annoncé à partir du fd 3 comme `close-on-exec`.
- Appelez `listen_fd(index)` (indexé à zéro) pour récupérer chaque descripteur avant d’en fermer aucun. L’environnement est conservé afin que des recherches répétées renvoient le même descripteur.
- Utilisez `tcp_listener_from_raw_fd(fd)` ou `unix_listener_from_raw_fd(fd)` à l’intérieur d’un bloc `unsafe` uniquement lorsque vous possédez exclusivement `fd` et empêchez toute fermeture ou tout remplacement concurrent. Chaque fonction valide la famille de socket, le type de flux et l’état d’écoute et active `close-on-exec`. En cas de `Result.Err(IoError)`, l’appelant conserve la possession de `fd`. Les chemins d’écouteurs Unix doivent être de l’UTF-8 valide. Les plateformes non prises en charge renvoient une erreur d’opération non supportée.

## Modules d’aide RFC {#rfc-helper-modules}

`core.net` fournit des analyseurs RFC et moteurs de décision autonomes, sobres en allocations, utilisables dans les clients, serveurs, CDN et mandataires inverses :

| Module | RFC | API clé |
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
    // 1. Appartenance CIDR
    let mut allow = CidrSet.new();
    let _ = allow.add_text(&"10.0.0.0/8");
    assert(allow.contains(&IpAddr.v4(10, 42, 0, 1)));

    // 2. Résolution HTTP Range (RFC 9110 §14)
    if let Result.Ok(rs) = parse_range_header(&"bytes=0-99, 50-199") {
        if let Result.Ok(merged) = resolve_and_merge(&rs, 1000_u64) {
            let hdr = encode_content_range(&merged[0], 1000_u64);
            assert_eq(hdr, "bytes 0-199/1000");
        }
    }

    // 3. Négociation de contenu
    let prefs = parse_accept(&"text/html;q=0.8, application/json;q=1.0");
    let offers: List<Text> = ["text/html", "application/json"];
    assert_eq(select_best_media(&prefs, &offers), Maybe.Some("application/json"));

    // 4. Directives Cache-Control
    let cc = parse_cache_control(&"public, max-age=60, stale-while-revalidate=30");
    assert_eq(cc.max_age, Maybe.Some(60_u64));

    // 5. Analyseur incrémental de requêtes HTTP/1.1
    let mut parser = HttpParser.request();
    let raw = b"GET /health HTTP/1.1\r\nHost: example.com\r\n\r\n";
    if parser.feed(raw) is ParseProgress.Done { .. } {
        assert_eq(parser.path(raw), b"/health");
    }

    // 6. En-tête Link (RFC 8288), modèle d’URI (RFC 6570), IPv6 canonique (RFC 5952)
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

## Voir aussi {#see-also}

- **[`core.net.tls13`](/fr/docs/stdlib/net/tls/)** — moteur protocolaire TLS 1.3 en pur Verum (RFC 8446).
- **[`core.net.quic`](/fr/docs/stdlib/net/quic/)** — transport QUIC v1 en pur Verum (RFC 9000 / 9001 / 9002).
- **[`core.net.http3` / `core.net.h3`](/fr/docs/stdlib/net/http3/)** — HTTP/3 et QPACK en pur Verum (RFC 9114 / 9204).
- **[`core.net.http2`](/fr/docs/stdlib/http2)** — cadrage HTTP/2, HPACK et machine à états de flux en pur Verum.
- **[`core.net.proxy`](/fr/docs/stdlib/proxy)** — primitives de pool amont, bilan de santé, équilibreur de charge, disjoncteur, nouvelle tentative et limiteur de débit.
- **[`core.net.weft`](/fr/docs/stdlib/net/weft/overview)** — framework de serveur HTTP typé et mandataire inverse.
- **[`core.io`](/fr/docs/stdlib/io)** — protocoles `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[`core.async`](/fr/docs/stdlib/async)** — exécuteur et concurrence structurée pilotant les E/S réseau.
- **[`core.sys`](/fr/docs/stdlib/sys)** — appels système V-LLSI sous la pile réseau.
- **[`core.encoding`](/fr/docs/stdlib/encoding)** — JSON, CBOR, MessagePack, Base64, Base32, hexadécimal, PEM, varint, DER.
- **[Primitives d’authentification `core.security`](/fr/docs/stdlib/security/auth-primitives)** — JWT, COSE, TOTP, hachage de mots de passe, jetons CSPRNG, HPKE, Merkle.
