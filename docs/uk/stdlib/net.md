---
sidebar_position: 1
title: net
description: "TCP, UDP, сокети домену Unix, DNS, HTTP/1.1, HTTP/2, HTTP/3, QUIC, TLS 1.3, WebSocket та допоміжні модулі мережевих RFC."
status: partial
status_detail: "Парасолькові реекспорти, URL, CIDR, кеш HTTP, діапазони HTTP, шаблони URI та окремі листові модулі HTTP/2, HTTP/3, QUIC і TLS 1.3 стабільні в інтерпретаторі; TCP, UDP, Unix, DNS, розв'язання, HTTP, клієнт HTTP/1.1, HTTP/2, HTTP/3, QUIC, TLS 1.3 (включно з клієнтським і серверним скінченними автоматами рукостискання та сесіями з типізованим станом), WebSocket, зворотний проксі, Weft (парасольковий модуль, H3/TLS та набори для кожного підмодуля), завершення роботи й узгодження вмісту мають часткове покриття в інтерпретаторі до досягнення повного міжрівневого паритету та паритету на реальних сокетах."
locale: "uk"
canonicalId: "stdlib/net"
canonicalSha256: "43c17b4af6490545"
slug: "/uk/docs/stdlib/net"
---

# `core.net` — мережева взаємодія {#core-net-networking}

`core.net` — це доменна мережева підсистема Verum (**Кільце 5 — domain** у `core/rings.toml`, із чистими значеннями адрес у `core.net.addr` на рівні **Кільце 1 — platform** і значеннями URL у `core.net.url` на рівні **Кільце 2 — data**). Вона надає синхронні й асинхронні транспортні сокети, DNS-резолвер чистою мовою Verum, стеки протоколів TLS 1.3 / QUIC / HTTP/2 / HTTP/3 чистою мовою Verum, клієнт HTTP/1.1, фреймінг WebSocket, сокети домену Unix із передаванням дескрипторів та допоміжні парсери RFC.

Мережеві API безпосередньо націлені на системний інтерфейс Verum V-LLSI. Обробники хостового інтерпретатора можуть делегувати виклики платформному середовищу виконання хоста; згенерована AOT-мережева підсистема повинна дотримуватися суворої цільової межі без libc (прямі системні виклики в Linux та FreeBSD, `libSystem.B.dylib` у macOS, системний ABI `kernel32.dll`/`ntdll.dll`/Winsock у Windows). Обидва шляхи реалізують однакову семантику API. Див. [вимоги до залежностей хоста та AOT](/uk/docs/architecture/no-libc-architecture).

## Каталог підмодулів {#submodule-directory}

Монтуйте поширені типи безпосередньо з `core.net` або зі спеціалізованих підмодулів нижче.

| Модуль | Шлях монтування | Роль | Відповідність |
| --- | --- | --- | --- |
| Парасольковий | `core.net` / `core.net.prelude` | Реекспорти основних типів адрес, сокетів, DNS, HTTP і TLS | **stable** — [core-tests/net/mod](https://github.com/verum-lang/verum/tree/main/core-tests/net/mod) |
| Адреси | `core.net.addr` | `IpAddr`, `Ipv4Addr`, `Ipv6Addr`, `SocketAddr`, `SocketAddrV4`, `SocketAddrV6`, `AddrParseError` (Кільце 1) | **partial** — [core-tests/net/addr](https://github.com/verum-lang/verum/tree/main/core-tests/net/addr) |
| Розв'язання | `core.net.resolve` | Протокол `ToSocketAddrs`, що поєднує числові літерали та імена хостів DNS | **partial** — [core-tests/net/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/net/resolve) |
| TCP | `core.net.tcp` | `TcpStream`, `TcpListener`, `Incoming`, `Shutdown` (синхронний + асинхронний) | **partial** — [core-tests/net/tcp](https://github.com/verum-lang/verum/tree/main/core-tests/net/tcp) |
| UDP | `core.net.udp` | Дейтаграми `UdpSocket`, мультикаст, опції класу трафіку (синхронний + асинхронний) | **partial** — [core-tests/net/udp](https://github.com/verum-lang/verum/tree/main/core-tests/net/udp) |
| Сокети Unix | `core.net.unix` | `UnixStream`, `UnixListener`, `PeerCred`, `ShutdownKind`, передавання дескрипторів `SCM_RIGHTS` | **partial** — [core-tests/net/unix](https://github.com/verum-lang/verum/tree/main/core-tests/net/unix) |
| DNS | `core.net.dns` | Дротовий резолвер RFC 1035 (`Resolver`, `lookup_host`, `lookup_addr`, `DnsRecord`, `DnsError`) | **partial** — [core-tests/net/dns](https://github.com/verum-lang/verum/tree/main/core-tests/net/dns) |
| URL | `core.net.url` | Загальний RFC 3986 `Url`, `UrlError`, `percent_encode`, `percent_decode` (Кільце 2) | **stable** — [core-tests/net/url](https://github.com/verum-lang/verum/tree/main/core-tests/net/url) |
| Типи HTTP | `core.net.http` | `Method`, `StatusCode`, `Version`, `Headers`, `Request`, `Response`, `Cookie`, `HttpUrl`, `HttpClient`, `HttpHandler` | **partial** — [core-tests/net/http](https://github.com/verum-lang/verum/tree/main/core-tests/net/http) |
| Клієнт HTTP/1.1 | `core.net.http1_client` | `Http1Client`, що реалізує `HttpClient` поверх TCP і TLS 1.3 | **partial** — [core-tests/net/http1_client](https://github.com/verum-lang/verum/tree/main/core-tests/net/http1_client) |
| Парсер HTTP/1.1 | `core.net.http_parser` | Інкрементальний безкопійний `HttpParser`, `HeaderView`, `ChunkedDecoder` | **partial** — [core-tests/net/http_parser](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_parser) |
| Транспорт TLS | `core.net.tls` | `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` поверх TLS 1.3 чистою мовою Verum | **partial** — [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| Рушій TLS 1.3 | [`core.net.tls13`](/uk/docs/stdlib/net/tls/) | Рівень записів RFC 8446, розклад ключів, рукостискання `ClientSm`/`ServerSm` і сесії `TlsClient`/`TlsServer` із типізованим станом чистою мовою Verum | **partial** — [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| WebSocket | `core.net.websocket` | `WsFrame`, `WsOpcode`, `CloseCode` за RFC 6455, `encode`/`decode`, виведення ключа рукостискання | **partial** — [core-tests/net/websocket](https://github.com/verum-lang/verum/tree/main/core-tests/net/websocket) |
| HTTP/2 | [`core.net.http2`](/uk/docs/stdlib/http2) | Кадри RFC 7540 / 9113, HPACK (RFC 7541), скінченний автомат потоків, налаштування | **partial** — [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| QUIC | [`core.net.quic`](/uk/docs/stdlib/net/quic/) | Транспорт QUIC v1 чистою мовою Verum (RFC 9000 / 9001 / 9002) | **partial** — [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| HTTP/3 | [`core.net.http3`](/uk/docs/stdlib/net/http3/) / `core.net.h3` | HTTP/3 (RFC 9114) і QPACK (RFC 9204) чистою мовою Verum поверх QUIC | **partial** — [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| Зворотний проксі | [`core.net.proxy`](/uk/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer`, `RateLimiter` | **partial** — [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| Сервер Weft | [`core.net.weft`](/uk/docs/stdlib/net/weft/overview) | Типізований фреймворк HTTP-сервера, посередницьке ПЗ, маршрутизація, зворотний тиск, SPIFFE | **partial** — [core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft) |
| Завершення та FD | `core.net.shutdown` | `GracefulShutdown`, `ConnectionGuard`, `listen_fds`, помічники активації сокетів | **partial** — [core-tests/net/shutdown](https://github.com/verum-lang/verum/tree/main/core-tests/net/shutdown) |
| Блоки CIDR | `core.net.cidr` | Розбір префіксів IPv4/IPv6, перевірка належності та нормалізація `Cidr`, `CidrSet` | **stable** — [core-tests/net/cidr](https://github.com/verum-lang/verum/tree/main/core-tests/net/cidr) |
| Кеш HTTP | `core.net.http_cache` | RFC 9111 `CacheControl`, `current_age`, `freshness_lifetime_sec`, `decide` | **stable** — [core-tests/net/http_cache](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_cache) |
| Діапазони HTTP | `core.net.http_range` | RFC 9110 `parse_range_header`, `resolve_and_merge`, `encode_content_range` | **stable** — [core-tests/net/http_range](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_range) |
| Узгодження вмісту | `core.net.content_negotiation` | `parse_accept`, `parse_accept_encoding`, `select_best_media`, `select_best_coding` | **partial** — [core-tests/net/content_negotiation](https://github.com/verum-lang/verum/tree/main/core-tests/net/content_negotiation) |
| Заголовки Link | `core.net.link_header` | RFC 8288 `LinkEntry`, `parse`, `find_rel`, `format_link_header` | **partial** — [core-tests/net/link_header](https://github.com/verum-lang/verum/tree/main/core-tests/net/link_header) |
| Шаблони URI | `core.net.uri_template` | RFC 6570 `UriTemplate.parse`, `expand`, `TemplateValue` | **stable** — [core-tests/net/uri_template](https://github.com/verum-lang/verum/tree/main/core-tests/net/uri_template) |
| Канонічний IPv6 | `core.net.ipv6_canonical` | RFC 5952 `format_ipv6`, `canonicalize`, `equal_addresses` | **partial** — [core-tests/net/ipv6_canonical](https://github.com/verum-lang/verum/tree/main/core-tests/net/ipv6_canonical) |

Два додаткові внутрішні модулі (`public(in core.net)`) підтримують наведені вище транспорти й кодеки без розширення зовнішнього API: `core.net.header_huffman` реалізує спільний кодер/декодер Гаффмана за RFC 7541 §5.2, який використовують і HTTP/2 HPACK, і HTTP/3 QPACK, а `core.net.readiness` надає неблокувальний футур готовності дескриптора `AsyncIoReady`, спільний для сокетних транспортів.

## Швидкий старт {#quick-start}

Розберіть кінцеву точку IPv4 та URL за RFC 3986 без жодного мережевого вводу-виводу (як `core.net.addr`, так і `core.net.url` розташовані нижче рівня сокетів):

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

## Вибір потрібного шару {#choosing-the-right-layer}

| Потреба | Основний модуль (модулі) | Ключові типи та точки входу |
|---|---|---|
| Розбір IP, CIDR або URL (без вводу-виводу) | `core.net.addr`, `core.net.cidr`, `core.net.url` | `IpAddr`, `SocketAddr`, `Cidr`, `Url`, `UriTemplate` |
| Сирі TCP-, UDP- або Unix-доменні сокети | `core.net.tcp`, `core.net.udp`, `core.net.unix` | `TcpStream`, `TcpListener`, `UdpSocket`, `UnixStream` |
| Шифрований транспорт TCP (TLS 1.3) | `core.net.tls` (рушій: [`core.net.tls13`](/uk/docs/stdlib/net/tls/)) | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` |
| Вихідний клієнт HTTP/1.1 або HTTP/3 | `core.net.http1_client`, [`core.net.http3`](/uk/docs/stdlib/net/http3/) | `Http1Client`, `Http3Client`, `Request`, `Response` |
| Продакшн HTTP-сервер і проміжне ПЗ | [`core.net.weft`](/uk/docs/stdlib/net/weft/overview) | `Router`, `Handler`, `ServiceBuilder`, шари зворотного тиску та SPIFFE |
| Балансування навантаження, перевірка стану, стійкість | [`core.net.proxy`](/uk/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer` |
| Власні драйвери дротових протоколів | [`core.net.http2`](/uk/docs/stdlib/http2), [`core.net.quic`](/uk/docs/stdlib/net/quic/), `core.net.h3`, `core.net.websocket` | Кодеки HPACK/QPACK, транспорт QUIC v1, `WsFrame` |

## Адреси та URL (`addr`, `resolve`, `url`) {#addresses-and-urls-addr-resolve-url}

`core.net.addr` міститься в Кільці 1 без залежності від DNS, щоб нижчі шари (маршалінг системних сокетів, зіставлення SAN у X.509) могли конструювати й інспектувати значення IP без підтягування мережевого вводу-виведення. Розв'язання імен хостів через `ToSocketAddrs` міститься окремо в `core.net.resolve`.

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

    // Прив'яжіть порт 0, щоб ОС обрала ефемерний порт; with_port зберігає
    // flowinfo і scope_id IPv6 при застосуванні до IPv6 SocketAddr.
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

`core.net.url.Url.parse` повертає `Maybe.None` з `host()` для URL без authority, відкриває свою схему в нижньому регістрі через `scheme()` і повертає `Maybe.None` з `port()`, коли в URL не вказано явного порту. Монтуйте `Url` з `core.net` для загального типу URL за RFC 3986 та `HttpUrl` для типу URL HTTP-клієнта.

## TCP (`core.net.tcp`) {#tcp-core-net-tcp}

`TcpListener` і `TcpStream` є афінними типами: переміщення дескриптора передає володіння, а знищення власника закриває файловий дескриптор.

```verum
mount core.net.tcp.{TcpListener, TcpStream, Shutdown};
mount core.io.protocols.{Read, Write};
mount core.io.{IoError};

fn echo_once() -> Result<(), IoError> {
    let listener = TcpListener.bind("127.0.0.1:0")?;
    let local = listener.local_addr()?;

    // Підключення зі спільним монотонним дедлайном для всіх кінцевих точок-кандидатів.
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

### Тайм-аут з'єднання TCP і володіння сокетом {#tcp-connection-timeout-and-socket-ownership}

- `TcpStream.connect_timeout(address, timeout_ms)` приймає будь-яку кінцеву точку `ToSocketAddrs` і додатний тайм-аут у мілісекундах. Спроби підключення до кандидатів поділяють єдиний монотонний бюджет часу. Синхронне розв'язання імені також витрачає цей бюджет і може повернутися вже після спливання дедлайну. Успішний виклик повертає блокувальний потік, що підтримує `Read` і `Write`.
- `TcpStream.connect_async(address)` та `TcpListener.accept_async()` / `incoming_async()` надають неблокувальний асинхронний інтерфейс; `TcpListener.incoming()` повертає ітератор `Incoming` (що реалізує одночасно `Iterator` та `IntoIterator` для безпосереднього використання в циклах `for conn in listener.incoming()`); `TcpStream.read_async(&mut bytes)` і `write_all_bytes(&bytes)` працюють із `List<Byte>` і `&[Byte]`.
- `set_read_timeout` і `set_write_timeout` впливають лише на один напрямок за раз. Передайте `Maybe.None`, щоб скинути відповідний тайм-аут. У Windows тайм-аут має вміщуватися у беззнакове 32-бітне значення в мілісекундах.
- У Linux та macOS `TcpStream.try_clone()` повертає другий дескриптор для тієї самої кінцевої точки, який можна закрити незалежно. У Windows `try_clone()` повертає `IoError` із видом `Unsupported`.
- `as_raw_fd()` позичає базовий `FileDesc`. Продублюйте його перед передаванням володіння іншій підсистемі.

## UDP (`core.net.udp`) {#udp-core-net-udp}

`UdpSocket` — це афінний дескриптор сокета для дейтаграм без встановлення з'єднання (`recv_from`/`send_to`) або підключених дейтаграм (`connect`/`recv`/`send`) з керуванням мультикастом і класом трафіку.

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

Для класифікації трафіку UDP `set_ip_tos` і `set_ipv6_tclass` запитують вихідний клас трафіку, тоді як `set_ip_recvtos` і `set_ipv6_recvtclass` запитують допоміжні дані для вхідних дейтаграм. Завжди перевіряйте повернутий `Result`: постачальник сокетів може відхилити опцію, і сам факт успішного виклику не доводить, який саме клас трафіку спостерігав вузол-одержувач. Отримувачі мультикасту налаштовують належність до групи за допомогою `join_multicast_v4` / `leave_multicast_v4`, `set_multicast_ttl_v4` і `set_multicast_loop_v4`. Як і у `TcpStream`, `UdpSocket.try_clone()` дублює дескриптор у Linux та macOS і повертає `Unsupported` у Windows.

## DNS (`core.net.dns`) {#dns-core-net-dns}

`core.net.dns` реалізує дротовий протокол RFC 1035 поверх UDP із переходом на TCP для обрізаних відповідей та обмеженим переходом за вказівниками стиснення (`DNS_MAX_POINTER_DEPTH = 16`).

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
        // DnsRecordEntry має публічні поля `record: DnsRecord` та `ttl: Int`.
        // record_type() повертає Text у власності з мнемонікою ("A", "AAAA", "MX", ...).
        let kind = entry.record.record_type();
        print(f"MX record ({kind}, ttl={entry.ttl})");
    }
    Result.Ok(())
}
```

`DnsRecord.record_type()` повертає `Text` у власності з мнемонікою запису (`A`, `AAAA`, `CNAME`, `NS`, `PTR`, `MX`, `TXT`, `SRV`, `SOA`), тож мітка залишається дійсною після виходу запису з області видимості. Асинхронними точками входу є `lookup_host_async`, `lookup_addr_async` і `resolve_async`.

## Типи HTTP і клієнт HTTP/1.1 (`http`, `http1_client`) {#http-types-and-http-1-1-client-http-http1client}

`core.net.http` визначає незалежні від протоколу типи HTTP (`Method`, `StatusCode`, `Version`, `Headers`, `Request`, `Response`, `Cookie`, `SameSite`, `HttpUrl`, `ClientConfig`, `HttpPoolConfig`, `HttpClient`, `HttpHandler`). `core.net.http1_client.Http1Client` реалізує `HttpClient` поверх TCP і TLS 1.3 чистою мовою Verum.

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

- Транспорт HTTP, що реалізує `core.net.http.HttpClient`, може спожити запит за допомогою `request.into_parts()`, отримавши `(Method, Text, Version, Headers, Maybe<List<Byte>>)`. `Maybe.None` і `Maybe.Some([])` залишаються розрізнюваними.
- Клонування `Cookie` зберігає його необов'язкову політику `SameSite`. Cookie без політики пропускає цей атрибут у `to_set_cookie_header()`; `SameSite.None`, `SameSite.Lax` і `SameSite.Strict` формують відповідні атрибути `SameSite=`.

## Транспорт TLS {#tls-transport}

`core.net.tls` реалізує транспорт TLS 1.3 чистою мовою Verum поверх [`core.net.tls13`](/uk/docs/stdlib/net/tls/) (RFC 8446), без потреби в зовнішній бібліотеці TLS на C або окремому хостовому провайдері TLS. `SystemCerts.load()` завантажує довірені кореневі сертифікати з `SSL_CERT_FILE` (коли задана й доступна для читання) та канонічних системних пакетів PEM у macOS, Linux, Windows і FreeBSD.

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

- `TlsStream.connect(tcp, server_name, &config)` споживає підключений `TcpStream`, ім'я хоста SNI та клієнтський `TlsConfig`.
- `TlsStream.accept(tcp, &config)` виконує серверне рукостискання за конфігурацією `TlsConfig.server().with_identity(cert, key)`. `TlsConfig.is_server()` повідомляє налаштовану роль.
- Для зручності при прямому підключенні або прийманні з'єднань `TlsConnector` (`from_config`, `connect(host, port)`) і `TlsAcceptor` (`new(cert, key)`, `accept(tcp)`) обгортають `TlsConfig`.
- Встановлений `TlsStream` відкриває методи `local_addr()`, `set_read_timeout()`, `alpn_protocol()`, `negotiated_version()`, `peer_certificate()`, `peer_cert_hash_sha256()`, `export_keying_material(...)` та вивантаження TLS у ядро Linux через `enable_ktls(&mut self)`.
- Адаптери MySQL і PostgreSQL переходять на шифроване введення-виведення лише після успішного завершення рукостискання. `Server.serve_tls` у Weft приймає з'єднання TCP і виконує серверне рукостискання TLS 1.3 чистою мовою Verum перед викликом HTTP.

## Потоки домену Unix і передавання дескрипторів (`core.net.unix`) {#unix-domain-streams-and-descriptor-passing-core-net-unix}

У Linux та macOS `UnixListener` і `UnixStream` забезпечують локальні IPC-потоки із запитами облікових даних вузла ядра та передаванням файлових дескрипторів через `SCM_RIGHTS`.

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

- Видаляйте шлях сокета у файловій системі після закриття `UnixListener`, якщо потрібно повторно використати цей шлях.
- `UnixStream.read_async(&mut bytes).await` додає байти до `List<Byte>` із зарезервованою місткістю та повертає кількість доданих байтів. Після того як партнер викликає `shutdown(ShutdownKind.Write)`, читання повертає `0`, щойно буферизовані байти вичерпано.
- `stream.peer_cred()` опитує ядро й повертає `PeerCred { pid: Int32, uid: UInt32, gid: UInt32 }`. Від'ємне `pid` вказує на невідомий процес. Для перевірок ідентичності завжди покладайтеся на `peer_cred()`, а не на створені застосунком записи `PeerCred`.

### Передавання файлових дескрипторів (`SCM_RIGHTS`) {#passing-file-descriptors-scmrights}

`send_fds` і `recv_fds` у `core.net.unix` націлені на little-endian 64-бітні Linux та macOS і повертають `Result<Int, FdPassingError>` з використанням `core.sys.common.FileDesc`. Подавайте непорожній зріз байтів; кожен виклик обробляє до 4096 байтів і 253 дескрипторів.

- `stream.send_fds(buf, fds)` позичає `&[Byte]` і `&[FileDesc]`; відправник зберігає володіння. Після часткового додатного запису надішліть решту байтів корисного навантаження без повторного передавання дескрипторів.
- `stream.recv_fds(buf, fds)` записує у `&mut [Byte]` і додає отримані дескриптори до `&mut List<FileDesc>`. Викликач володіє кожним отриманим дескриптором і повинен закрити його рівно один раз. `Result.Ok(0)` позначає кінець потоку.
- Linux встановлює close-on-exec атомарно під час інсталяції отриманих дескрипторів. У macOS `recv_fds` встановлює close-on-exec після отримання; серіалізуйте виклики щодо `fork`/`exec`, щоб дочірні процеси не могли успадкувати дескриптори в цьому вікні. У разі помилки приймання відновлені дескриптори закриваються, а наявні записи в `fds` залишаються недоторканими, хоча сокет уже міг спожити байти корисного навантаження.

| Варіант `FdPassingError` | Значення |
| --- | --- |
| `Os(code)` | Системний виклик завершився з платформним кодом `errno`. |
| `Malformed(message)` | Некоректний ввід або керувальні дані, включно з порожнім зрізом байтів чи надто великою кількістю дескрипторів. |
| `ControlBufferTooSmall { need, have }` | Необхідний і доступний простір допоміжного буфера в байтах; при обрізанні `need` може бути нижньою межею. |
| `NotImplemented(message)` | Цільова платформа не підтримує передавання дескрипторів. |

:::note{title="Перевірка на платформах"}
Перевірки живих сокетів охоплюють передавання дескрипторів через пакетний інтерпретатор macOS. Виконання на Linux і нативні бінарні файли AOT для `SCM_RIGHTS` залишаються неверифікованими.
:::

## Фреймінг WebSocket (`core.net.websocket`) {#websocket-framing-core-net-websocket}

`core.net.websocket` реалізує дротовий фреймінг RFC 6455 і виведення ключа відкривального рукостискання без прив'язки до конкретного циклу сокетів.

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

## Успадковані слухачі та плавне завершення (`core.net.shutdown`) {#inherited-listeners-and-graceful-shutdown-core-net-shutdown}

`core.net.shutdown` надає `GracefulShutdown` + афінний `ConnectionGuard` для відстеження активних з'єднань відносно `CancellationToken`, а також активацію сокетів у стилі systemd у Linux та macOS.

- Викликайте `listen_fds()` один раз на старті перед повторним використанням дескрипторів чи запуском потоків. Функція перевіряє `LISTEN_PID` проти поточного процесу та розбирає додатне десяткове `LISTEN_FDS` (і перевіряє `LISTEN_PIDFDID` у Linux за наявності), позначаючи кожен оголошений дескриптор починаючи з fd 3 прапорцем close-on-exec.
- Викличте `listen_fd(index)` (з нульовим індексом), щоб отримати всі дескриптори перед тим, як закривати будь-який із них. Середовище зберігається, тож повторні звернення повертають той самий дескриптор.
- Використовуйте `tcp_listener_from_raw_fd(fd)` або `unix_listener_from_raw_fd(fd)` усередині блока `unsafe` лише тоді, коли ви виключно володієте `fd` і запобігаєте конкурентному закриттю чи підміні. Кожна функція перевіряє сімейство сокета, потоковий тип і стан прослуховування та вмикає close-on-exec. За `Result.Err(IoError)` викликач зберігає володіння `fd`. Шляхи Unix-слухача мають бути коректним UTF-8. Непідтримувані платформи повертають помилку непідтримуваної операції.

## Допоміжні модулі RFC {#rfc-helper-modules}

`core.net` постачає автономні, ощадливі до алокацій парсери RFC і рушії рішень, придатні для клієнтів, серверів, CDN та зворотних проксі:

| Модуль | RFC | Ключовий API |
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
    // 1. Належність до CIDR
    let mut allow = CidrSet.new();
    let _ = allow.add_text(&"10.0.0.0/8");
    assert(allow.contains(&IpAddr.v4(10, 42, 0, 1)));

    // 2. Розв'язання HTTP Range (RFC 9110 §14)
    if let Result.Ok(rs) = parse_range_header(&"bytes=0-99, 50-199") {
        if let Result.Ok(merged) = resolve_and_merge(&rs, 1000_u64) {
            let hdr = encode_content_range(&merged[0], 1000_u64);
            assert_eq(hdr, "bytes 0-199/1000");
        }
    }

    // 3. Узгодження вмісту
    let prefs = parse_accept(&"text/html;q=0.8, application/json;q=1.0");
    let offers: List<Text> = ["text/html", "application/json"];
    assert_eq(select_best_media(&prefs, &offers), Maybe.Some("application/json"));

    // 4. Директиви Cache-Control
    let cc = parse_cache_control(&"public, max-age=60, stale-while-revalidate=30");
    assert_eq(cc.max_age, Maybe.Some(60_u64));

    // 5. Інкрементальний парсер запитів HTTP/1.1
    let mut parser = HttpParser.request();
    let raw = b"GET /health HTTP/1.1\r\nHost: example.com\r\n\r\n";
    if parser.feed(raw) is ParseProgress.Done { .. } {
        assert_eq(parser.path(raw), b"/health");
    }

    // 6. Заголовок Link (RFC 8288), шаблон URI (RFC 6570), канонічний IPv6 (RFC 5952)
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

## Див. також {#see-also}

- **[`core.net.tls13`](/uk/docs/stdlib/net/tls/)** — рушій протоколу TLS 1.3 чистою мовою Verum (RFC 8446).
- **[`core.net.quic`](/uk/docs/stdlib/net/quic/)** — транспорт QUIC v1 чистою мовою Verum (RFC 9000 / 9001 / 9002).
- **[`core.net.http3` / `core.net.h3`](/uk/docs/stdlib/net/http3/)** — HTTP/3 і QPACK чистою мовою Verum (RFC 9114 / 9204).
- **[`core.net.http2`](/uk/docs/stdlib/http2)** — фреймінг HTTP/2, HPACK і скінченний автомат потоків чистою мовою Verum.
- **[`core.net.proxy`](/uk/docs/stdlib/proxy)** — пул висхідних вузлів, перевірка справності, балансувальник навантаження, автоматичний розрив ланцюга, повторні спроби та обмежувач частоти.
- **[`core.net.weft`](/uk/docs/stdlib/net/weft/overview)** — типізований фреймворк HTTP-сервера та зворотного проксі.
- **[`core.io`](/uk/docs/stdlib/io)** — протоколи `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[`core.async`](/uk/docs/stdlib/async)** — виконавець і структурована конкурентність, що керують мережевим вводом-виведенням.
- **[`core.sys`](/uk/docs/stdlib/sys)** — системні виклики V-LLSI під мережевим стеком.
- **[`core.encoding`](/uk/docs/stdlib/encoding)** — JSON, CBOR, MessagePack, Base64, Base32, hex, PEM, varint, DER.
- **[Примітиви автентифікації `core.security`](/uk/docs/stdlib/security/auth-primitives)** — JWT, COSE, TOTP, гешування паролів, токени CSPRNG, HPKE, Меркл.
