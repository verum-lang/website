---
sidebar_position: 1
title: net
description: TCP, UDP, sockets de domínio Unix, DNS, HTTP/1.1, HTTP/2, HTTP/3, QUIC, TLS 1.3, WebSocket e auxiliares de rede RFC.
status: partial
status_detail: "Reexportações agregadas, URL, CIDR, cache HTTP, intervalos HTTP, modelos de URI e módulos folha selecionados de HTTP/2, HTTP/3, QUIC e TLS 1.3 são estáveis no interpretador; TCP, UDP, Unix, DNS, resolução, HTTP, cliente HTTP/1.1, HTTP/2, HTTP/3, QUIC, TLS 1.3 (incluindo máquinas de estados de handshake cliente/servidor e sessões de estado tipado), WebSocket, proxy reverso, Weft (agregado mais H3/TLS e suítes por submódulo), encerramento e negociação de conteúdo possuem cobertura parcial no interpretador enquanto aguardam paridade completa entre camadas e com sockets reais."
locale: "pt-br"
canonicalId: "stdlib/net"
canonicalSha256: "43c17b4af6490545"
slug: "/pt-br/docs/stdlib/net"
---

# `core.net` — Redes {#core-net-networking}

`core.net` é o subsistema de redes de domínio do Verum (**Ring 5 — domain** em `core/rings.toml`, com valores puros de endereço em `core.net.addr` no **Ring 1 — platform** e valores de URL em `core.net.url` no **Ring 2 — data**). Ele fornece sockets de transporte síncronos e assíncronos, um resolvedor DNS em Verum puro, pilhas de protocolo TLS 1.3 / QUIC / HTTP/2 / HTTP/3 em Verum puro, um cliente HTTP/1.1, enquadramento WebSocket, sockets de domínio Unix com passagem de descritores e analisadores utilitários de RFCs.

As APIs de rede visam diretamente a interface de sistema V-LLSI do Verum. Os manipuladores do interpretador no host podem delegar por meio do runtime da plataforma hospedeira; o código de rede AOT gerado deve obedecer estritamente à fronteira de destino sem libc (syscalls diretas no Linux e FreeBSD, `libSystem.B.dylib` no macOS, ABI de sistema `kernel32.dll`/`ntdll.dll`/Winsock no Windows). Ambos os caminhos implementam a mesma semântica de API. Consulte os [requisitos de dependência do host e AOT](/pt-br/docs/architecture/no-libc-architecture).

## Diretório de submódulos {#submodule-directory}

Importe tipos comuns diretamente de `core.net` ou dos submódulos dedicados abaixo.

| Módulo | Caminho de importação | Papel | Conformidade |
| --- | --- | --- | --- |
| Agregador | `core.net` / `core.net.prelude` | Reexportações dos tipos centrais de endereço, socket, DNS, HTTP e TLS | **stable** — [core-tests/net/mod](https://github.com/verum-lang/verum/tree/main/core-tests/net/mod) |
| Endereços | `core.net.addr` | `IpAddr`, `Ipv4Addr`, `Ipv6Addr`, `SocketAddr`, `SocketAddrV4`, `SocketAddrV6`, `AddrParseError` (Ring 1) | **partial** — [core-tests/net/addr](https://github.com/verum-lang/verum/tree/main/core-tests/net/addr) |
| Resolução | `core.net.resolve` | Protocolo `ToSocketAddrs` ligando literais numéricos e nomes de host DNS | **partial** — [core-tests/net/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/net/resolve) |
| TCP | `core.net.tcp` | `TcpStream`, `TcpListener`, `Incoming`, `Shutdown` (síncrono + assíncrono) | **partial** — [core-tests/net/tcp](https://github.com/verum-lang/verum/tree/main/core-tests/net/tcp) |
| UDP | `core.net.udp` | Datagramas `UdpSocket`, multicast, opções de classe de tráfego (síncrono + assíncrono) | **partial** — [core-tests/net/udp](https://github.com/verum-lang/verum/tree/main/core-tests/net/udp) |
| Sockets Unix | `core.net.unix` | `UnixStream`, `UnixListener`, `PeerCred`, `ShutdownKind`, passagem de descritores `SCM_RIGHTS` | **partial** — [core-tests/net/unix](https://github.com/verum-lang/verum/tree/main/core-tests/net/unix) |
| DNS | `core.net.dns` | Resolvedor de rede RFC 1035 (`Resolver`, `lookup_host`, `lookup_addr`, `DnsRecord`, `DnsError`) | **partial** — [core-tests/net/dns](https://github.com/verum-lang/verum/tree/main/core-tests/net/dns) |
| URL | `core.net.url` | `Url` geral RFC 3986, `UrlError`, `percent_encode`, `percent_decode` (Ring 2) | **stable** — [core-tests/net/url](https://github.com/verum-lang/verum/tree/main/core-tests/net/url) |
| Tipos HTTP | `core.net.http` | `Method`, `StatusCode`, `Version`, `Headers`, `Request`, `Response`, `Cookie`, `HttpUrl`, `HttpClient`, `HttpHandler` | **partial** — [core-tests/net/http](https://github.com/verum-lang/verum/tree/main/core-tests/net/http) |
| Cliente HTTP/1.1 | `core.net.http1_client` | `Http1Client` implementando `HttpClient` sobre TCP e TLS 1.3 | **partial** — [core-tests/net/http1_client](https://github.com/verum-lang/verum/tree/main/core-tests/net/http1_client) |
| Analisador HTTP/1.1 | `core.net.http_parser` | `HttpParser` incremental sem cópia, `HeaderView`, `ChunkedDecoder` | **partial** — [core-tests/net/http_parser](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_parser) |
| Transporte TLS | `core.net.tls` | `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` sobre TLS 1.3 em Verum puro | **partial** — [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| Motor TLS 1.3 | [`core.net.tls13`](/pt-br/docs/stdlib/net/tls/) | Camada de registros RFC 8446 em Verum puro, cronograma de chaves, handshakes `ClientSm`/`ServerSm` e sessões de estado tipado `TlsClient`/`TlsServer` | **partial** — [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| WebSocket | `core.net.websocket` | `WsFrame`, `WsOpcode`, `CloseCode`, `encode`/`decode`, derivação de chave de handshake RFC 6455 | **partial** — [core-tests/net/websocket](https://github.com/verum-lang/verum/tree/main/core-tests/net/websocket) |
| HTTP/2 | [`core.net.http2`](/pt-br/docs/stdlib/http2) | Quadros RFC 7540 / 9113, HPACK (RFC 7541), FSM de stream e settings | **partial** — [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| QUIC | [`core.net.quic`](/pt-br/docs/stdlib/net/quic/) | Transporte QUIC v1 em Verum puro (RFC 9000 / 9001 / 9002) | **partial** — [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| HTTP/3 | [`core.net.http3`](/pt-br/docs/stdlib/net/http3/) / `core.net.h3` | HTTP/3 (RFC 9114) e QPACK (RFC 9204) em Verum puro sobre QUIC | **partial** — [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| Proxy reverso | [`core.net.proxy`](/pt-br/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer`, `RateLimiter` | **partial** — [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| Servidor Weft | [`core.net.weft`](/pt-br/docs/stdlib/net/weft/overview) | Framework de servidor HTTP tipado, middleware, roteamento, contrapressão, SPIFFE | **partial** — [core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft) |
| Encerramento e FDs | `core.net.shutdown` | `GracefulShutdown`, `ConnectionGuard`, `listen_fds`, auxiliares de ativação por socket | **partial** — [core-tests/net/shutdown](https://github.com/verum-lang/verum/tree/main/core-tests/net/shutdown) |
| Blocos CIDR | `core.net.cidr` | Análise de prefixos IPv4/IPv6 `Cidr` e `CidrSet`, pertinência e normalização | **stable** — [core-tests/net/cidr](https://github.com/verum-lang/verum/tree/main/core-tests/net/cidr) |
| Cache HTTP | `core.net.http_cache` | `CacheControl`, `current_age`, `freshness_lifetime_sec`, `decide` da RFC 9111 | **stable** — [core-tests/net/http_cache](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_cache) |
| Intervalos HTTP | `core.net.http_range` | `parse_range_header`, `resolve_and_merge`, `encode_content_range` da RFC 9110 | **stable** — [core-tests/net/http_range](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_range) |
| Negociação de conteúdo | `core.net.content_negotiation` | `parse_accept`, `parse_accept_encoding`, `select_best_media`, `select_best_coding` | **partial** — [core-tests/net/content_negotiation](https://github.com/verum-lang/verum/tree/main/core-tests/net/content_negotiation) |
| Cabeçalhos Link | `core.net.link_header` | `LinkEntry`, `parse`, `find_rel`, `format_link_header` da RFC 8288 | **partial** — [core-tests/net/link_header](https://github.com/verum-lang/verum/tree/main/core-tests/net/link_header) |
| Modelos de URI | `core.net.uri_template` | `UriTemplate.parse`, `expand`, `TemplateValue` da RFC 6570 | **stable** — [core-tests/net/uri_template](https://github.com/verum-lang/verum/tree/main/core-tests/net/uri_template) |
| IPv6 canônico | `core.net.ipv6_canonical` | `format_ipv6`, `canonicalize`, `equal_addresses` da RFC 5952 | **partial** — [core-tests/net/ipv6_canonical](https://github.com/verum-lang/verum/tree/main/core-tests/net/ipv6_canonical) |

Dois módulos internos adicionais (`public(in core.net)`) dão suporte aos transportes e codecs acima sem ampliar a API externa. `core.net.header_huffman` implementa o codificador/decodificador Huffman compartilhado da RFC 7541 §5.2 usado tanto pelo HPACK do HTTP/2 quanto pelo QPACK do HTTP/3, enquanto `core.net.readiness` fornece o futuro não bloqueante `AsyncIoReady` de prontidão de descritores compartilhado pelos transportes de socket.

## Início rápido {#quick-start}

Analise um endpoint IPv4 e uma URL RFC 3986 sem nenhuma E/S de rede (tanto `core.net.addr` quanto `core.net.url` ficam abaixo da camada de sockets):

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

## Escolhendo a camada certa {#choosing-the-right-layer}

| Necessidade | Módulo(s) principal(is) | Tipos principais e pontos de entrada |
|---|---|---|
| Analisar IPs, CIDRs ou URLs (sem E/S) | `core.net.addr`, `core.net.cidr`, `core.net.url` | `IpAddr`, `SocketAddr`, `Cidr`, `Url`, `UriTemplate` |
| Sockets brutos TCP, UDP ou de domínio Unix | `core.net.tcp`, `core.net.udp`, `core.net.unix` | `TcpStream`, `TcpListener`, `UdpSocket`, `UnixStream` |
| Transporte TCP criptografado (TLS 1.3) | `core.net.tls` (motor: [`core.net.tls13`](/pt-br/docs/stdlib/net/tls/)) | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` |
| Cliente HTTP/1.1 ou HTTP/3 de saída | `core.net.http1_client`, [`core.net.http3`](/pt-br/docs/stdlib/net/http3/) | `Http1Client`, `Http3Client`, `Request`, `Response` |
| Servidor HTTP e middleware de produção | [`core.net.weft`](/pt-br/docs/stdlib/net/weft/overview) | `Router`, `Handler`, `ServiceBuilder`, camadas de contrapressão e SPIFFE |
| Balanceamento de carga, verificações de integridade, resiliência | [`core.net.proxy`](/pt-br/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer` |
| Drivers personalizados de protocolo em nível de transmissão | [`core.net.http2`](/pt-br/docs/stdlib/http2), [`core.net.quic`](/pt-br/docs/stdlib/net/quic/), `core.net.h3`, `core.net.websocket` | Codecs HPACK/QPACK, transporte QUIC v1, `WsFrame` |

## Endereços e URLs (`addr`, `resolve`, `url`) {#addresses-and-urls-addr-resolve-url}

`core.net.addr` reside no Ring 1 sem dependência de DNS, de modo que camadas inferiores (empacotamento de sockets de sistema, correspondência SAN de X.509) possam construir e inspecionar valores de IP sem puxar E/S de rede. A resolução de nomes de host via `ToSocketAddrs` reside separadamente em `core.net.resolve`.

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

    // Vincule a porta 0 para deixar o SO escolher uma porta efêmera; with_port preserva
    // flowinfo e scope_id IPv6 quando aplicado a um SocketAddr IPv6.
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

`core.net.url.Url.parse` retorna `Maybe.None` de `host()` para URLs sem autoridade, expõe seu esquema em letras minúsculas por meio de `scheme()` e retorna `Maybe.None` de `port()` quando a URL omite uma porta explícita. Importe `Url` de `core.net` para o tipo geral de URL da RFC 3986 e `HttpUrl` para o tipo de URL do cliente HTTP.

## TCP (`core.net.tcp`) {#tcp-core-net-tcp}

`TcpListener` e `TcpStream` são tipos afins: mover um handle transfere a posse, e descartar o proprietário fecha o descritor de arquivo.

```verum
mount core.net.tcp.{TcpListener, TcpStream, Shutdown};
mount core.io.protocols.{Read, Write};
mount core.io.{IoError};

fn echo_once() -> Result<(), IoError> {
    let listener = TcpListener.bind("127.0.0.1:0")?;
    let local = listener.local_addr()?;

    // Conecta com um prazo monotônico compartilhado entre todos os endpoints candidatos.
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

### Tempo limite de conexão TCP e posse do socket {#tcp-connection-timeout-and-socket-ownership}

- `TcpStream.connect_timeout(address, timeout_ms)` aceita qualquer endpoint `ToSocketAddrs` e um tempo limite positivo em milissegundos. Conexões candidatas compartilham um único orçamento monotônico. A resolução síncrona de nomes também consome o orçamento e pode retornar após o prazo. Uma chamada bem-sucedida retorna um fluxo bloqueante com suporte a `Read` e `Write`.
- `TcpStream.connect_async(address)` e `TcpListener.accept_async()` / `incoming_async()` expõem a superfície assíncrona não bloqueante; `TcpListener.incoming()` retorna um iterador `Incoming` (que implementa tanto `Iterator` quanto `IntoIterator` para laços `for conn in listener.incoming()` diretos); `TcpStream.read_async(&mut bytes)` e `write_all_bytes(&bytes)` funcionam com `List<Byte>` e `&[Byte]`.
- `set_read_timeout` e `set_write_timeout` afetam uma direção de cada vez. Passe `Maybe.None` para limpar esse tempo limite. No Windows, o tempo limite deve caber em um valor sem sinal de 32 bits em milissegundos.
- No Linux e no macOS, `TcpStream.try_clone()` retorna um segundo handle fechável de forma independente para o mesmo endpoint. No Windows, `try_clone()` retorna um `IoError` com tipo `Unsupported`.
- `as_raw_fd()` empresta o `FileDesc` subjacente. Duplique-o antes de transferir a posse para outro subsistema.

## UDP (`core.net.udp`) {#udp-core-net-udp}

`UdpSocket` é um handle de socket afim para datagramas sem conexão (`recv_from`/`send_to`) ou conectados (`connect`/`recv`/`send`), com controles de multicast e classe de tráfego.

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

Para classificação de tráfego UDP, `set_ip_tos` e `set_ipv6_tclass` solicitam uma classe de tráfego de saída, enquanto `set_ip_recvtos` e `set_ipv6_recvtclass` solicitam dados auxiliares para datagramas de entrada. Inspecione sempre o `Result` retornado: um provedor de socket pode recusar uma opção, e uma chamada bem-sucedida por si só não prova qual classe de tráfego um par observou. Receptores multicast configuram pertinência a grupos com `join_multicast_v4` / `leave_multicast_v4`, `set_multicast_ttl_v4` e `set_multicast_loop_v4`. Assim como `TcpStream`, `UdpSocket.try_clone()` duplica o handle no Linux e no macOS e retorna `Unsupported` no Windows.

## DNS (`core.net.dns`) {#dns-core-net-dns}

`core.net.dns` implementa o protocolo de rede RFC 1035 sobre UDP com fallback para TCP em respostas truncadas e seguimento limitado de ponteiros de compressão (`DNS_MAX_POINTER_DEPTH = 16`).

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
        // DnsRecordEntry possui campos públicos `record: DnsRecord` e `ttl: Int`.
        // record_type() retorna um mnemônico Text próprio ("A", "AAAA", "MX", ...).
        let kind = entry.record.record_type();
        print(f"MX record ({kind}, ttl={entry.ttl})");
    }
    Result.Ok(())
}
```

`DnsRecord.record_type()` retorna um `Text` próprio contendo o mnemônico do registro (`A`, `AAAA`, `CNAME`, `NS`, `PTR`, `MX`, `TXT`, `SRV`, `SOA`), de modo que o rótulo permanece válido após o registro sair de escopo. Os pontos de entrada assíncronos são `lookup_host_async`, `lookup_addr_async` e `resolve_async`.

## Tipos HTTP e cliente HTTP/1.1 (`http`, `http1_client`) {#http-types-and-http-1-1-client-http-http1client}

`core.net.http` define tipos HTTP neutros quanto a protocolo (`Method`, `StatusCode`, `Version`, `Headers`, `Request`, `Response`, `Cookie`, `SameSite`, `HttpUrl`, `ClientConfig`, `HttpPoolConfig`, `HttpClient`, `HttpHandler`). `core.net.http1_client.Http1Client` implementa `HttpClient` sobre TCP e TLS 1.3 em Verum puro.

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

- Um transporte HTTP que implementa `core.net.http.HttpClient` pode consumir uma requisição com `request.into_parts()`, produzindo `(Method, Text, Version, Headers, Maybe<List<Byte>>)`. `Maybe.None` e `Maybe.Some([])` permanecem distinguíveis.
- Clonar um `Cookie` preserva sua política opcional `SameSite`. Um cookie sem política omite o atributo de `to_set_cookie_header()`; `SameSite.None`, `SameSite.Lax` e `SameSite.Strict` emitem seus respectivos atributos `SameSite=`.

## Transporte TLS {#tls-transport}

`core.net.tls` implementa transporte TLS 1.3 em Verum puro sobre [`core.net.tls13`](/pt-br/docs/stdlib/net/tls/) (RFC 8446), sem exigir uma biblioteca TLS externa em C ou um provedor TLS separado do host. `SystemCerts.load()` carrega certificados raiz confiáveis de `SSL_CERT_FILE` (quando definido e legível) e dos pacotes PEM canônicos do sistema operacional no macOS, Linux, Windows e FreeBSD.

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

- `TlsStream.connect(tcp, server_name, &config)` consome um `TcpStream` conectado, um nome de host SNI e um `TlsConfig` de cliente.
- `TlsStream.accept(tcp, &config)` executa o handshake de servidor usando uma configuração `TlsConfig.server().with_identity(cert, key)`. `TlsConfig.is_server()` informa o papel configurado.
- Por conveniência ao conectar ou aceitar diretamente, `TlsConnector` (`from_config`, `connect(host, port)`) e `TlsAcceptor` (`new(cert, key)`, `accept(tcp)`) encapsulam `TlsConfig`.
- Um `TlsStream` estabelecido expõe `local_addr()`, `set_read_timeout()`, `alpn_protocol()`, `negotiated_version()`, `peer_certificate()`, `peer_cert_hash_sha256()`, `export_keying_material(...)` e offload TLS do kernel Linux via `enable_ktls(&mut self)`.
- Os adaptadores MySQL e PostgreSQL alternam para E/S criptografada somente após o handshake ser bem-sucedido. `Server.serve_tls` do Weft aceita conexões TCP e executa o handshake de servidor TLS 1.3 em Verum puro antes de invocar HTTP.

## Fluxos de domínio Unix e passagem de descritores (`core.net.unix`) {#unix-domain-streams-and-descriptor-passing-core-net-unix}

No Linux e no macOS, `UnixListener` e `UnixStream` fornecem fluxos de IPC local com consultas de credenciais de pares do kernel e transferência de descritores de arquivo `SCM_RIGHTS`.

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

- Remova o nome de caminho de um socket de sistema de arquivos após fechar `UnixListener` se precisar reutilizar esse caminho.
- `UnixStream.read_async(&mut bytes).await` acrescenta a uma `List<Byte>` com capacidade reservada e retorna o número de bytes acrescentados. Depois que o par chama `shutdown(ShutdownKind.Write)`, a leitura retorna `0` assim que os bytes em buffer forem drenados.
- `stream.peer_cred()` consulta o kernel e retorna um `PeerCred { pid: Int32, uid: UInt32, gid: UInt32 }`. Um `pid` negativo indica um processo desconhecido. Confie sempre em `peer_cred()` para verificações de identidade em vez de registros `PeerCred` construídos pela aplicação.

### Passagem de descritores de arquivo (`SCM_RIGHTS`) {#passing-file-descriptors-scmrights}

`send_fds` e `recv_fds` em `core.net.unix` visam Linux e macOS little-endian de 64 bits e retornam `Result<Int, FdPassingError>` usando `core.sys.common.FileDesc`. Forneça uma fatia de bytes não vazia; cada chamada trata até 4096 bytes e 253 descritores.

- `stream.send_fds(buf, fds)` empresta `&[Byte]` e `&[FileDesc]`; o remetente mantém a posse. Após uma escrita parcial positiva, envie os bytes restantes da carga útil sem repetir os descritores.
- `stream.recv_fds(buf, fds)` escreve em `&mut [Byte]` e acrescenta os descritores recebidos a `&mut List<FileDesc>`. O chamador possui cada descritor recebido e deve fechá-lo exatamente uma vez. `Result.Ok(0)` indica fim de fluxo.
- O Linux define close-on-exec atomicamente ao instalar descritores recebidos. No macOS, `recv_fds` define close-on-exec após o recebimento; serialize chamadas com `fork`/`exec` para que processos filhos não possam herdar descritores nessa janela. Em caso de erro de recebimento, os descritores recuperados são fechados e as entradas existentes em `fds` permanecem intactas, embora o socket possa ter consumido bytes da carga útil.

| Variante de `FdPassingError` | Significado |
| --- | --- |
| `Os(code)` | Uma chamada de sistema falhou com o `errno` da plataforma. |
| `Malformed(message)` | Entrada ou dados de controle inválidos, incluindo uma fatia de bytes vazia ou descritores em excesso. |
| `ControlBufferTooSmall { need, have }` | Espaço de buffer auxiliar necessário e disponível em bytes; em caso de truncamento, `need` pode ser um limite inferior. |
| `NotImplemented(message)` | A plataforma alvo não oferece suporte à passagem de descritores. |

:::note{title="Verificação de plataforma"}
Verificações com sockets reais cobrem a transferência de descritores por meio do interpretador empacotado no macOS. A execução no Linux e binários nativos AOT permanecem não verificados para `SCM_RIGHTS`.
:::

## Enquadramento WebSocket (`core.net.websocket`) {#websocket-framing-core-net-websocket}

`core.net.websocket` implementa o enquadramento de transmissão RFC 6455 e a derivação de chave do handshake de abertura sem acoplamento a um laço de socket específico.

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

## Ouvintes herdados e encerramento gracioso (`core.net.shutdown`) {#inherited-listeners-and-graceful-shutdown-core-net-shutdown}

`core.net.shutdown` fornece `GracefulShutdown` + `ConnectionGuard` afim para rastrear conexões em andamento contra um `CancellationToken`, bem como ativação por socket no estilo systemd no Linux e macOS.

- Chame `listen_fds()` uma vez na inicialização antes de reutilizar descritores ou criar threads. Ele verifica `LISTEN_PID` contra o processo atual e analisa um decimal positivo `LISTEN_FDS` (e verifica `LISTEN_PIDFDID` no Linux quando fornecido), marcando cada descritor anunciado a partir do fd 3 como close-on-exec.
- Chame `listen_fd(index)` (baseado em zero) para recuperar cada descritor antes de fechar qualquer um deles. O ambiente é retido para que buscas repetidas retornem o mesmo descritor.
- Use `tcp_listener_from_raw_fd(fd)` ou `unix_listener_from_raw_fd(fd)` dentro de um bloco `unsafe` somente quando você possuir `fd` exclusivamente e impedir fechamento ou substituição concorrente. Cada função valida a família do socket, o tipo de fluxo e o estado de escuta e habilita close-on-exec. Em `Result.Err(IoError)`, o chamador mantém a posse de `fd`. Caminhos de ouvintes Unix devem ser UTF-8 válidos. Plataformas não suportadas retornam um erro de operação não suportada.

## Módulos auxiliares de RFC {#rfc-helper-modules}

`core.net` fornece analisadores e motores de decisão de RFC independentes e com disciplina de alocação, utilizáveis em clientes, servidores, CDNs e proxies reversos:

| Módulo | RFC | API principal |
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
    // 1. Pertinência CIDR
    let mut allow = CidrSet.new();
    let _ = allow.add_text(&"10.0.0.0/8");
    assert(allow.contains(&IpAddr.v4(10, 42, 0, 1)));

    // 2. Resolução de intervalo HTTP (RFC 9110 §14)
    if let Result.Ok(rs) = parse_range_header(&"bytes=0-99, 50-199") {
        if let Result.Ok(merged) = resolve_and_merge(&rs, 1000_u64) {
            let hdr = encode_content_range(&merged[0], 1000_u64);
            assert_eq(hdr, "bytes 0-199/1000");
        }
    }

    // 3. Negociação de conteúdo
    let prefs = parse_accept(&"text/html;q=0.8, application/json;q=1.0");
    let offers: List<Text> = ["text/html", "application/json"];
    assert_eq(select_best_media(&prefs, &offers), Maybe.Some("application/json"));

    // 4. Diretivas Cache-Control
    let cc = parse_cache_control(&"public, max-age=60, stale-while-revalidate=30");
    assert_eq(cc.max_age, Maybe.Some(60_u64));

    // 5. Analisador incremental de requisição HTTP/1.1
    let mut parser = HttpParser.request();
    let raw = b"GET /health HTTP/1.1\r\nHost: example.com\r\n\r\n";
    if parser.feed(raw) is ParseProgress.Done { .. } {
        assert_eq(parser.path(raw), b"/health");
    }

    // 6. Cabeçalho Link (RFC 8288), modelo de URI (RFC 6570), IPv6 canônico (RFC 5952)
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

## Veja também {#see-also}

- **[`core.net.tls13`](/pt-br/docs/stdlib/net/tls/)** — motor de protocolo TLS 1.3 em Verum puro (RFC 8446).
- **[`core.net.quic`](/pt-br/docs/stdlib/net/quic/)** — transporte QUIC v1 em Verum puro (RFC 9000 / 9001 / 9002).
- **[`core.net.http3` / `core.net.h3`](/pt-br/docs/stdlib/net/http3/)** — HTTP/3 e QPACK em Verum puro (RFC 9114 / 9204).
- **[`core.net.http2`](/pt-br/docs/stdlib/http2)** — enquadramento HTTP/2, HPACK e máquina de estados de stream em Verum puro.
- **[`core.net.proxy`](/pt-br/docs/stdlib/proxy)** — pool de upstreams, verificação de integridade, balanceador de carga, disjuntor, nova tentativa e primitivas de limitação de taxa.
- **[`core.net.weft`](/pt-br/docs/stdlib/net/weft/overview)** — framework de servidor HTTP tipado e proxy reverso.
- **[`core.io`](/pt-br/docs/stdlib/io)** — protocolos `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[`core.async`](/pt-br/docs/stdlib/async)** — executor e concorrência estruturada conduzindo E/S de rede.
- **[`core.sys`](/pt-br/docs/stdlib/sys)** — syscalls V-LLSI sob a pilha de rede.
- **[`core.encoding`](/pt-br/docs/stdlib/encoding)** — JSON, CBOR, MessagePack, Base64, Base32, hex, PEM, varint, DER.
- **[primitivas de autenticação `core.security`](/pt-br/docs/stdlib/security/auth-primitives)** — JWT, COSE, TOTP, hashing de senhas, tokens CSPRNG, HPKE, Merkle.
