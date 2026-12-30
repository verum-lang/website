---
sidebar_position: 1
title: net
description: TCP, UDP, sockets de dominio Unix, DNS, HTTP/1.1, HTTP/2, HTTP/3, QUIC, TLS 1.3, WebSocket y utilidades RFC de red.
status: partial
status_detail: "Las reexportaciones del paraguas, URL, CIDR, caché HTTP, rangos HTTP, plantillas URI y módulos hoja seleccionados de HTTP/2, HTTP/3, QUIC y TLS 1.3 son estables bajo el intérprete; TCP, UDP, Unix, DNS, resolución, HTTP, cliente HTTP/1.1, HTTP/2, HTTP/3, QUIC, TLS 1.3 (incluidas las máquinas de estado de apretón de manos cliente/servidor y las sesiones con estado tipado), WebSocket, proxy inverso, Weft (paraguas más H3/TLS y suites por submódulo), apagado y negociación de contenido cuentan con cobertura parcial en el intérprete a la espera de paridad completa entre niveles y con sockets reales."
locale: "es"
canonicalId: "stdlib/net"
canonicalSha256: "13000d403518059b"
slug: "/es/docs/stdlib/net"
---

# `core.net` — Redes {#core-net-networking}

`core.net` es el subsistema de red de dominio de Verum (**Anillo 5 — domain** en `core/rings.toml`, con valores puros de direcciones en `core.net.addr` en el **Anillo 1 — platform** y valores de URL en `core.net.url` en el **Anillo 2 — data**). Proporciona sockets de transporte síncronos y asíncronos, un resolvedor DNS en Verum puro, pilas de protocolos TLS 1.3 / QUIC / HTTP/2 / HTTP/3 en Verum puro, un cliente HTTP/1.1, entramado WebSocket, sockets de dominio Unix con paso de descriptores y analizadores utilitarios RFC.

Las APIs de red apuntan directamente a la interfaz de sistema V-LLSI de Verum. Los manejadores del intérprete anfitrión pueden delegar en el entorno de ejecución de la plataforma anfitriona; la red AOT generada debe obedecer la frontera estricta del destino sin libc (llamadas directas al sistema en Linux y FreeBSD, `libSystem.B.dylib` en macOS, ABI del sistema `kernel32.dll`/`ntdll.dll`/Winsock en Windows). Ambas rutas implementan la misma semántica de API. Consulte los [requisitos de dependencias de anfitrión y AOT](/es/docs/architecture/no-libc-architecture).

## Directorio de submódulos {#submodule-directory}

Importe los tipos comunes directamente desde `core.net` o desde los submódulos dedicados que figuran a continuación.

| Módulo | Ruta de importación | Rol | Conformidad |
| --- | --- | --- | --- |
| Paraguas | `core.net` / `core.net.prelude` | Reexportaciones de tipos principales de direcciones, sockets, DNS, HTTP y TLS | **stable** — [core-tests/net/mod](https://github.com/verum-lang/verum/tree/main/core-tests/net/mod) |
| Direcciones | `core.net.addr` | `IpAddr`, `Ipv4Addr`, `Ipv6Addr`, `SocketAddr`, `SocketAddrV4`, `SocketAddrV6`, `AddrParseError` (Anillo 1) | **partial** — [core-tests/net/addr](https://github.com/verum-lang/verum/tree/main/core-tests/net/addr) |
| Resolución | `core.net.resolve` | Protocolo `ToSocketAddrs` que enlaza literales numéricos y nombres de anfitrión DNS | **partial** — [core-tests/net/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/net/resolve) |
| TCP | `core.net.tcp` | `TcpStream`, `TcpListener`, `Incoming`, `Shutdown` (síncrono + asíncrono) | **partial** — [core-tests/net/tcp](https://github.com/verum-lang/verum/tree/main/core-tests/net/tcp) |
| UDP | `core.net.udp` | Datagramas `UdpSocket`, multidifusión, opciones de clase de tráfico (síncrono + asíncrono) | **partial** — [core-tests/net/udp](https://github.com/verum-lang/verum/tree/main/core-tests/net/udp) |
| Sockets Unix | `core.net.unix` | `UnixStream`, `UnixListener`, `PeerCred`, `ShutdownKind`, paso de descriptores `SCM_RIGHTS` | **partial** — [core-tests/net/unix](https://github.com/verum-lang/verum/tree/main/core-tests/net/unix) |
| DNS | `core.net.dns` | Resolvedor de cable RFC 1035 (`Resolver`, `lookup_host`, `lookup_addr`, `DnsRecord`, `DnsError`) | **partial** — [core-tests/net/dns](https://github.com/verum-lang/verum/tree/main/core-tests/net/dns) |
| URL | `core.net.url` | `Url` general RFC 3986, `UrlError`, `percent_encode`, `percent_decode` (Anillo 2) | **stable** — [core-tests/net/url](https://github.com/verum-lang/verum/tree/main/core-tests/net/url) |
| Tipos HTTP | `core.net.http` | `Method`, `StatusCode`, `Version`, `Headers`, `Request`, `Response`, `Cookie`, `HttpUrl`, `HttpClient`, `HttpHandler` | **partial** — [core-tests/net/http](https://github.com/verum-lang/verum/tree/main/core-tests/net/http) |
| Cliente HTTP/1.1 | `core.net.http1_client` | `Http1Client` que implementa `HttpClient` sobre TCP y TLS 1.3 | **partial** — [core-tests/net/http1_client](https://github.com/verum-lang/verum/tree/main/core-tests/net/http1_client) |
| Analizador HTTP/1.1 | `core.net.http_parser` | `HttpParser` incremental de copia cero, `HeaderView`, `ChunkedDecoder` | **partial** — [core-tests/net/http_parser](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_parser) |
| Transporte TLS | `core.net.tls` | `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` sobre TLS 1.3 en Verum puro | **partial** — [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| Motor TLS 1.3 | [`core.net.tls13`](/es/docs/stdlib/net/tls/) | Capa de registros RFC 8446, esquema de claves, apretones de manos `ClientSm`/`ServerSm` y sesiones `TlsClient`/`TlsServer` con estado tipado en Verum puro | **partial** — [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| WebSocket | `core.net.websocket` | `WsFrame`, `WsOpcode`, `CloseCode`, `encode`/`decode` según RFC 6455, derivación de clave de apretón de manos | **partial** — [core-tests/net/websocket](https://github.com/verum-lang/verum/tree/main/core-tests/net/websocket) |
| HTTP/2 | [`core.net.http2`](/es/docs/stdlib/http2) | Tramas RFC 7540 / 9113, HPACK (RFC 7541), máquina de estados de flujo, ajustes | **partial** — [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| QUIC | [`core.net.quic`](/es/docs/stdlib/net/quic/) | Transporte QUIC v1 en Verum puro (RFC 9000 / 9001 / 9002) | **partial** — [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| HTTP/3 | [`core.net.http3`](/es/docs/stdlib/net/http3/) / `core.net.h3` | HTTP/3 (RFC 9114) y QPACK (RFC 9204) en Verum puro sobre QUIC | **partial** — [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| Proxy inverso | [`core.net.proxy`](/es/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer`, `RateLimiter` | **partial** — [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| Servidor Weft | [`core.net.weft`](/es/docs/stdlib/net/weft/overview) | Marco de servidor HTTP tipado, middleware, enrutamiento, contrapresión, SPIFFE | **partial** — [core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft) |
| Apagado y FDs | `core.net.shutdown` | `GracefulShutdown`, `ConnectionGuard`, `listen_fds`, auxiliares de activación de sockets | **partial** — [core-tests/net/shutdown](https://github.com/verum-lang/verum/tree/main/core-tests/net/shutdown) |
| Bloques CIDR | `core.net.cidr` | `Cidr`, `CidrSet` análisis de prefijos IPv4/IPv6, contención y normalización | **stable** — [core-tests/net/cidr](https://github.com/verum-lang/verum/tree/main/core-tests/net/cidr) |
| Caché HTTP | `core.net.http_cache` | RFC 9111 `CacheControl`, `current_age`, `freshness_lifetime_sec`, `decide` | **stable** — [core-tests/net/http_cache](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_cache) |
| Rangos HTTP | `core.net.http_range` | RFC 9110 `parse_range_header`, `resolve_and_merge`, `encode_content_range` | **stable** — [core-tests/net/http_range](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_range) |
| Negociación de contenido | `core.net.content_negotiation` | `parse_accept`, `parse_accept_encoding`, `select_best_media`, `select_best_coding` | **partial** — [core-tests/net/content_negotiation](https://github.com/verum-lang/verum/tree/main/core-tests/net/content_negotiation) |
| Cabeceras Link | `core.net.link_header` | RFC 8288 `LinkEntry`, `parse`, `find_rel`, `format_link_header` | **partial** — [core-tests/net/link_header](https://github.com/verum-lang/verum/tree/main/core-tests/net/link_header) |
| Plantillas URI | `core.net.uri_template` | RFC 6570 `UriTemplate.parse`, `expand`, `TemplateValue` | **stable** — [core-tests/net/uri_template](https://github.com/verum-lang/verum/tree/main/core-tests/net/uri_template) |
| IPv6 canónico | `core.net.ipv6_canonical` | RFC 5952 `format_ipv6`, `canonicalize`, `equal_addresses` | **partial** — [core-tests/net/ipv6_canonical](https://github.com/verum-lang/verum/tree/main/core-tests/net/ipv6_canonical) |

Dos módulos internos adicionales (`public(in core.net)`) dan soporte a los transportes y códecs anteriores sin ampliar la API externa: `core.net.header_huffman` implementa el codificador/decodificador Huffman compartido según RFC 7541 §5.2 utilizado tanto por HTTP/2 HPACK como por HTTP/3 QPACK, y `core.net.readiness` proporciona el futuro no bloqueante `AsyncIoReady` de disponibilidad de descriptores compartido por los transportes de sockets.

## Inicio rápido {#quick-start}

Analice un punto final IPv4 y una URL según RFC 3986 sin ninguna E/S de red (tanto `core.net.addr` como `core.net.url` se sitúan por debajo de la capa de sockets):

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

## Elegir la capa adecuada {#choosing-the-right-layer}

| Necesidad | Módulo(s) principal(es) | Tipos clave y puntos de entrada |
|---|---|---|
| Analizar IPs, CIDRs o URLs (sin E/S) | `core.net.addr`, `core.net.cidr`, `core.net.url` | `IpAddr`, `SocketAddr`, `Cidr`, `Url`, `UriTemplate` |
| Sockets TCP, UDP o de dominio Unix sin procesar | `core.net.tcp`, `core.net.udp`, `core.net.unix` | `TcpStream`, `TcpListener`, `UdpSocket`, `UnixStream` |
| Transporte TCP cifrado (TLS 1.3) | `core.net.tls` (motor: [`core.net.tls13`](/es/docs/stdlib/net/tls/)) | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` |
| Cliente HTTP/1.1 o HTTP/3 saliente | `core.net.http1_client`, [`core.net.http3`](/es/docs/stdlib/net/http3/) | `Http1Client`, `Http3Client`, `Request`, `Response` |
| Servidor HTTP y middleware de producción | [`core.net.weft`](/es/docs/stdlib/net/weft/overview) | `Router`, `Handler`, `ServiceBuilder`, capas de contrapresión y SPIFFE |
| Balanceo de carga, comprobaciones de salud y resiliencia | [`core.net.proxy`](/es/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer` |
| Controladores de protocolo de cable personalizados | [`core.net.http2`](/es/docs/stdlib/http2), [`core.net.quic`](/es/docs/stdlib/net/quic/), `core.net.h3`, `core.net.websocket` | Códecs HPACK/QPACK, transporte QUIC v1, `WsFrame` |

## Direcciones y URLs (`addr`, `resolve`, `url`) {#addresses-and-urls-addr-resolve-url}

`core.net.addr` reside en el Anillo 1 sin dependencia de DNS para que las capas inferiores (serialización de sockets del sistema, coincidencia SAN X.509) puedan construir e inspeccionar valores IP sin arrastrar E/S de red. La resolución de nombres de anfitrión mediante `ToSocketAddrs` reside por separado en `core.net.resolve`.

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

    // Vincule al puerto 0 para que el SO elija un puerto efímero; with_port conserva
    // flowinfo y scope_id de IPv6 cuando se aplica a un SocketAddr IPv6.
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

`core.net.url.Url.parse` devuelve `Maybe.None` desde `host()` para URLs sin autoridad, expone su esquema en minúsculas mediante `scheme()` y devuelve `Maybe.None` desde `port()` cuando la URL omite un puerto explícito. Importe `Url` desde `core.net` para el tipo general de URL RFC 3986 y `HttpUrl` para el tipo de URL del cliente HTTP.

## TCP (`core.net.tcp`) {#tcp-core-net-tcp}

`TcpListener` y `TcpStream` son tipos afines: mover un manejador transfiere la propiedad y destruir el propietario cierra el descriptor de archivo.

```verum
mount core.net.tcp.{TcpListener, TcpStream, Shutdown};
mount core.io.protocols.{Read, Write};
mount core.io.{IoError};

fn echo_once() -> Result<(), IoError> {
    let listener = TcpListener.bind("127.0.0.1:0")?;
    let local = listener.local_addr()?;

    // Conectar con un plazo monótono compartido entre todos los extremos candidatos.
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

### Tiempo de espera de conexión TCP y propiedad del socket {#tcp-connection-timeout-and-socket-ownership}

- `TcpStream.connect_timeout(address, timeout_ms)` acepta cualquier extremo `ToSocketAddrs` y un tiempo límite positivo en milisegundos. Las conexiones candidatas comparten un único presupuesto monótono. La resolución síncrona de nombres también consume el presupuesto y puede retornar después del plazo límite. Una llamada exitosa devuelve un flujo bloqueante que implementa `Read` y `Write`.
- `TcpStream.connect_async(address)` y `TcpListener.accept_async()` / `incoming_async()` exponen la superficie asíncrona no bloqueante; `TcpListener.incoming()` devuelve un iterador `Incoming` (que implementa tanto `Iterator` como `IntoIterator` para bucles directos `for conn in listener.incoming()`); `TcpStream.read_async(&mut bytes)` y `write_all_bytes(&bytes)` funcionan con `List<Byte>` y `&[Byte]`.
- `set_read_timeout` y `set_write_timeout` afectan a una dirección cada vez. Pase `Maybe.None` para limpiar ese tiempo límite. En Windows, el tiempo límite debe caber en un valor de milisegundos sin signo de 32 bits.
- En Linux y macOS, `TcpStream.try_clone()` devuelve un segundo manejador cerrable de forma independiente para el mismo extremo. En Windows, `try_clone()` devuelve un `IoError` de tipo `Unsupported`.
- `as_raw_fd()` toma prestado el `FileDesc` subyacente. Duplíquelo antes de entregar la propiedad a otro subsistema.

## UDP (`core.net.udp`) {#udp-core-net-udp}

`UdpSocket` es un manejador de socket afín para datagramas sin conexión (`recv_from`/`send_to`) o conectados (`connect`/`recv`/`send`), con controles de multidifusión y clase de tráfico.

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

Para la clasificación de tráfico UDP, `set_ip_tos` y `set_ipv6_tclass` solicitan una clase de tráfico saliente, mientras que `set_ip_recvtos` y `set_ipv6_recvtclass` solicitan datos auxiliares para datagramas entrantes. Inspeccione siempre el `Result` devuelto: un proveedor de sockets puede rechazar una opción y una llamada exitosa por sí sola no puede probar qué clase de tráfico observó un par. Los receptores de multidifusión configuran la pertenencia a grupos con `join_multicast_v4` / `leave_multicast_v4`, `set_multicast_ttl_v4` y `set_multicast_loop_v4`. Al igual que `TcpStream`, `UdpSocket.try_clone()` duplica el manejador en Linux y macOS y devuelve `Unsupported` en Windows.

## DNS (`core.net.dns`) {#dns-core-net-dns}

`core.net.dns` implementa el protocolo de cable RFC 1035 sobre UDP con respaldo TCP para respuestas truncadas y seguimiento acotado de punteros de compresión (`DNS_MAX_POINTER_DEPTH = 16`).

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
        // DnsRecordEntry tiene campos públicos `record: DnsRecord` y `ttl: Int`.
        // record_type() devuelve un Text propio con el mnemónico ("A", "AAAA", "MX", ...).
        let kind = entry.record.record_type();
        print(f"MX record ({kind}, ttl={entry.ttl})");
    }
    Result.Ok(())
}
```

`DnsRecord.record_type()` devuelve un `Text` propio con el mnemónico del registro (`A`, `AAAA`, `CNAME`, `NS`, `PTR`, `MX`, `TXT`, `SRV`, `SOA`), de modo que la etiqueta sigue siendo válida después de que el registro salga de ámbito. Los puntos de entrada asíncronos son `lookup_host_async`, `lookup_addr_async` y `resolve_async`.

## Tipos HTTP y cliente HTTP/1.1 (`http`, `http1_client`) {#http-types-and-http-1-1-client-http-http1client}

`core.net.http` define tipos HTTP independientes del protocolo (`Method`, `StatusCode`, `Version`, `Headers`, `Request`, `Response`, `Cookie`, `SameSite`, `HttpUrl`, `ClientConfig`, `HttpPoolConfig`, `HttpClient`, `HttpHandler`). `core.net.http1_client.Http1Client` implementa `HttpClient` sobre TCP y TLS 1.3 en Verum puro.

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

- Un transporte HTTP que implemente `core.net.http.HttpClient` puede consumir una petición con `request.into_parts()`, produciendo `(Method, Text, Version, Headers, Maybe<List<Byte>>)`. `Maybe.None` y `Maybe.Some([])` permanecen distinguibles.
- Clonar un `Cookie` conserva su política opcional `SameSite`. Una cookie sin política omite el atributo de `to_set_cookie_header()`; `SameSite.None`, `SameSite.Lax` y `SameSite.Strict` emiten sus atributos `SameSite=` correspondientes.

## Transporte TLS {#tls-transport}

`core.net.tls` implementa transporte TLS 1.3 en Verum puro sobre [`core.net.tls13`](/es/docs/stdlib/net/tls/) (RFC 8446), sin requerir una biblioteca TLS en C externa ni un proveedor TLS separado del anfitrión. `SystemCerts.load()` carga certificados raíz de confianza desde `SSL_CERT_FILE` (cuando está definido y es legible) y desde los paquetes PEM canónicos del sistema operativo en macOS, Linux, Windows y FreeBSD.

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

- `TlsStream.connect(tcp, server_name, &config)` consume un `TcpStream` conectado, un nombre de anfitrión SNI y un `TlsConfig` de cliente.
- `TlsStream.accept(tcp, &config)` realiza el apretón de manos de servidor usando una configuración `TlsConfig.server().with_identity(cert, key)`. `TlsConfig.is_server()` informa el rol configurado.
- Por comodidad al conectar o aceptar directamente, `TlsConnector` (`from_config`, `connect(host, port)`) y `TlsAcceptor` (`new(cert, key)`, `accept(tcp)`) envuelven `TlsConfig`.
- Un `TlsStream` establecido expone `local_addr()`, `set_read_timeout()`, `alpn_protocol()`, `negotiated_version()`, `peer_certificate()`, `peer_cert_hash_sha256()`, `export_keying_material(...)` y descarga TLS en el núcleo Linux mediante `enable_ktls(&mut self)`.
- Los adaptadores de MySQL y PostgreSQL cambian a E/S cifrada únicamente después de que el apretón de manos tenga éxito. `Server.serve_tls` de Weft acepta conexiones TCP y ejecuta el apretón de manos de servidor TLS 1.3 en Verum puro antes de invocar HTTP.

## Flujos de dominio Unix y paso de descriptores (`core.net.unix`) {#unix-domain-streams-and-descriptor-passing-core-net-unix}

En Linux y macOS, `UnixListener` y `UnixStream` proporcionan flujos IPC locales con consultas de credenciales de par en el núcleo y transferencia de descriptores de archivo `SCM_RIGHTS`.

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

- Elimine el nombre de ruta de un socket del sistema de archivos tras cerrar `UnixListener` si necesita reutilizar esa ruta.
- `UnixStream.read_async(&mut bytes).await` añade bytes a una `List<Byte>` con capacidad reservada y devuelve el número de bytes añadidos. Después de que el par llame a `shutdown(ShutdownKind.Write)`, la lectura devuelve `0` una vez drenados los bytes en búfer.
- `stream.peer_cred()` consulta al núcleo y devuelve un `PeerCred { pid: Int32, uid: UInt32, gid: UInt32 }`. Un `pid` negativo indica un proceso desconocido. Confíe siempre en `peer_cred()` para comprobaciones de identidad en lugar de registros `PeerCred` construidos por la aplicación.

### Paso de descriptores de archivo (`SCM_RIGHTS`) {#passing-file-descriptors-scmrights}

`send_fds` y `recv_fds` en `core.net.unix` apuntan a Linux y macOS little-endian de 64 bits y devuelven `Result<Int, FdPassingError>` usando `core.sys.common.FileDesc`. Suministre un slice de bytes no vacío; cada llamada maneja hasta 4096 bytes y 253 descriptores.

- `stream.send_fds(buf, fds)` toma prestados `&[Byte]` y `&[FileDesc]`; el emisor conserva la propiedad. Tras una escritura parcial positiva, envíe los bytes de carga restantes sin repetir los descriptores.
- `stream.recv_fds(buf, fds)` escribe en `&mut [Byte]` y añade los descriptores recibidos a `&mut List<FileDesc>`. El llamador posee cada descriptor recibido y debe cerrarlo exactamente una vez. `Result.Ok(0)` indica fin de flujo.
- Linux activa *close-on-exec* de forma atómica al instalar descriptores recibidos. En macOS, `recv_fds` activa *close-on-exec* tras la recepción; serialice las llamadas con `fork`/`exec` para que los procesos hijos no puedan heredar descriptores en esa ventana. Ante un error de recepción, los descriptores recuperados se cierran y las entradas existentes en `fds` permanecen intactas, aunque el socket puede haber consumido bytes de carga.

| Variante de `FdPassingError` | Significado |
| --- | --- |
| `Os(code)` | Una llamada al sistema falló con el `errno` de la plataforma. |
| `Malformed(message)` | Entrada o datos de control inválidos, incluido un slice de bytes vacío o demasiados descriptores. |
| `ControlBufferTooSmall { need, have }` | Espacio de búfer auxiliar requerido y disponible en bytes; en caso de truncamiento `need` puede ser una cota inferior. |
| `NotImplemented(message)` | La plataforma de destino carece de soporte para paso de descriptores. |

:::note{title="Verificación de plataforma"}
Las comprobaciones con sockets reales cubren la transferencia de descriptores a través del intérprete empaquetado de macOS. La ejecución en Linux y los binarios nativos AOT siguen sin verificarse para `SCM_RIGHTS`.
:::

## Entramado WebSocket (`core.net.websocket`) {#websocket-framing-core-net-websocket}

`core.net.websocket` implementa el entramado de cable RFC 6455 y la derivación de clave del apretón de manos de apertura sin acoplarse a un bucle de socket específico.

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

## Escuchadores heredados y apagado ordenado (`core.net.shutdown`) {#inherited-listeners-and-graceful-shutdown-core-net-shutdown}

`core.net.shutdown` proporciona `GracefulShutdown` + `ConnectionGuard` afín para rastrear conexiones en curso frente a un `CancellationToken`, así como activación de sockets estilo systemd en Linux y macOS.

- Llame a `listen_fds()` una vez al arrancar antes de reutilizar descriptores o lanzar hilos. Comprueba `LISTEN_PID` frente al proceso actual y analiza un `LISTEN_FDS` decimal positivo (y verifica `LISTEN_PIDFDID` en Linux cuando se suministra), marcando cada descriptor anunciado a partir del fd 3 con *close-on-exec*.
- Llame a `listen_fd(index)` (basado en cero) para recuperar cada descriptor antes de cerrar cualquiera de ellos. El entorno se conserva para que búsquedas repetidas devuelvan el mismo descriptor.
- Use `tcp_listener_from_raw_fd(fd)` o `unix_listener_from_raw_fd(fd)` dentro de un bloque `unsafe` únicamente cuando posea en exclusiva `fd` y evite cierres o reemplazos concurrentes. Cada función valida la familia de sockets, el tipo de flujo y el estado de escucha, y habilita *close-on-exec*. Con `Result.Err(IoError)`, el llamador conserva la propiedad de `fd`. Las rutas de escuchadores Unix deben ser UTF-8 válido. Las plataformas no soportadas devuelven un error de operación no soportada.

## Módulos auxiliares RFC {#rfc-helper-modules}

`core.net` incluye analizadores RFC y motores de decisión autónomos y disciplinados en asignaciones, utilizables en clientes, servidores, CDNs y proxies inversos:

| Módulo | RFC | API clave |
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
    // 1. Contención CIDR
    let mut allow = CidrSet.new();
    let _ = allow.add_text(&"10.0.0.0/8");
    assert(allow.contains(&IpAddr.v4(10, 42, 0, 1)));

    // 2. Resolución de rangos HTTP (RFC 9110 §14)
    if let Result.Ok(rs) = parse_range_header(&"bytes=0-99, 50-199") {
        if let Result.Ok(merged) = resolve_and_merge(&rs, 1000_u64) {
            let hdr = encode_content_range(&merged[0], 1000_u64);
            assert_eq(hdr, "bytes 0-199/1000");
        }
    }

    // 3. Negociación de contenido
    let prefs = parse_accept(&"text/html;q=0.8, application/json;q=1.0");
    let offers: List<Text> = ["text/html", "application/json"];
    assert_eq(select_best_media(&prefs, &offers), Maybe.Some("application/json"));

    // 4. Directivas Cache-Control
    let cc = parse_cache_control(&"public, max-age=60, stale-while-revalidate=30");
    assert_eq(cc.max_age, Maybe.Some(60_u64));

    // 5. Analizador incremental de peticiones HTTP/1.1
    let mut parser = HttpParser.request();
    let raw = b"GET /health HTTP/1.1\r\nHost: example.com\r\n\r\n";
    if parser.feed(raw) is ParseProgress.Done { .. } {
        assert_eq(parser.path(raw), b"/health");
    }

    // 6. Cabecera Link (RFC 8288), plantilla URI (RFC 6570), IPv6 canónico (RFC 5952)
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

## Véase también {#see-also}

- **[`core.net.tls13`](/es/docs/stdlib/net/tls/)** — motor del protocolo TLS 1.3 en Verum puro (RFC 8446).
- **[`core.net.quic`](/es/docs/stdlib/net/quic/)** — transporte QUIC v1 en Verum puro (RFC 9000 / 9001 / 9002).
- **[`core.net.http3` / `core.net.h3`](/es/docs/stdlib/net/http3/)** — HTTP/3 y QPACK en Verum puro (RFC 9114 / 9204).
- **[`core.net.http2`](/es/docs/stdlib/http2)** — entramado HTTP/2, HPACK y máquina de estados de flujo en Verum puro.
- **[`core.net.proxy`](/es/docs/stdlib/proxy)** — primitivas de grupo de servidores ascendentes, comprobación de salud, balanceador de carga, disyuntor, reintento y limitador de tasa.
- **[`core.net.weft`](/es/docs/stdlib/net/weft/overview)** — marco tipado de servidor HTTP y proxy inverso.
- **[`core.io`](/es/docs/stdlib/io)** — protocolos `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[`core.async`](/es/docs/stdlib/async)** — ejecutor y concurrencia estructurada que impulsan la E/S de red.
- **[`core.sys`](/es/docs/stdlib/sys)** — llamadas al sistema V-LLSI bajo la pila de red.
- **[`core.encoding`](/es/docs/stdlib/encoding)** — JSON, CBOR, MessagePack, Base64, Base32, hex, PEM, varint, DER.
- **[Primitivas de autenticación de `core.security`](/es/docs/stdlib/security/auth-primitives)** — JWT, COSE, TOTP, hashing de contraseñas, tokens CSPRNG, HPKE, Merkle.
