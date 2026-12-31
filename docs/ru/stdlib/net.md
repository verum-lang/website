---
sidebar_position: 1
title: net
description: "TCP, UDP, сокеты домена Unix, DNS, HTTP/1.1, HTTP/2, HTTP/3, QUIC, TLS 1.3, WebSocket и сетевые вспомогательные модули RFC."
status: partial
status_detail: "Зонтичные реэкспорты, модули URL, CIDR, HTTP-кэша, HTTP-диапазонов, URI-шаблонов и отдельные листовые модули HTTP/2, HTTP/3, QUIC и TLS 1.3 стабильны в интерпретаторе; TCP, UDP, Unix, DNS, разрешение имён, HTTP, клиент HTTP/1.1, HTTP/2, HTTP/3, QUIC, TLS 1.3 (включая клиентский и серверный конечные автоматы рукопожатия и сессии с типизированным состоянием), WebSocket, обратный прокси, Weft (зонтичный модуль, H3/TLS и наборы для каждого подмодуля), завершение работы и согласование содержимого имеют частичное покрытие в интерпретаторе в ожидании полного межуровневого паритета и паритета на живых сокетах."
locale: "ru"
canonicalId: "stdlib/net"
canonicalSha256: "43c17b4af6490545"
slug: "/ru/docs/stdlib/net"
---

# `core.net` — сетевое взаимодействие {#core-net-networking}

`core.net` — это доменная сетевая подсистема Verum (**Кольцо 5 — domain** в
`core/rings.toml`, причём чистые значения адресов в `core.net.addr` находятся
в **Кольце 1 — platform**, а значения URL в `core.net.url` — в **Кольце 2 —
data**). Она предоставляет синхронные и асинхронные транспортные сокеты,
DNS-резолвер на чистом Verum, стеки протоколов TLS 1.3 / QUIC / HTTP/2 / HTTP/3
на чистом Verum, клиент HTTP/1.1, фрейминг WebSocket, сокеты домена Unix с
передачей дескрипторов и парсеры утилит RFC.

Сетевые API нацелены непосредственно на системный интерфейс Verum V-LLSI.
Обработчики хостового интерпретатора могут делегировать вызовы через среду
выполнения хост-платформы; сгенерированный сетевой код AOT обязан соблюдать
строгую границу цели без libc (прямые системные вызовы на Linux и FreeBSD,
`libSystem.B.dylib` на macOS, системный ABI `kernel32.dll`/`ntdll.dll`/Winsock
на Windows). Оба пути реализуют одинаковую семантику API. См.
[требования к зависимостям хоста и AOT](/ru/docs/architecture/no-libc-architecture).

## Справочник подмодулей {#submodule-directory}

Импортируйте общие типы напрямую из `core.net` или из специализированных
подмодулей ниже.

| Модуль | Путь импорта | Назначение | Соответствие |
| --- | --- | --- | --- |
| Зонтичный | `core.net` / `core.net.prelude` | Реэкспорты базовых типов адресов, сокетов, DNS, HTTP и TLS | **stable** — [core-tests/net/mod](https://github.com/verum-lang/verum/tree/main/core-tests/net/mod) |
| Адреса | `core.net.addr` | `IpAddr`, `Ipv4Addr`, `Ipv6Addr`, `SocketAddr`, `SocketAddrV4`, `SocketAddrV6`, `AddrParseError` (Кольцо 1) | **partial** — [core-tests/net/addr](https://github.com/verum-lang/verum/tree/main/core-tests/net/addr) |
| Разрешение имён | `core.net.resolve` | Протокол `ToSocketAddrs`, связывающий числовые литералы и имена хостов DNS | **partial** — [core-tests/net/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/net/resolve) |
| TCP | `core.net.tcp` | `TcpStream`, `TcpListener`, `Incoming`, `Shutdown` (синхронный и асинхронный) | **partial** — [core-tests/net/tcp](https://github.com/verum-lang/verum/tree/main/core-tests/net/tcp) |
| UDP | `core.net.udp` | Дейтаграммы `UdpSocket`, многоадресная рассылка, параметры класса трафика (синхронный и асинхронный) | **partial** — [core-tests/net/udp](https://github.com/verum-lang/verum/tree/main/core-tests/net/udp) |
| Сокеты Unix | `core.net.unix` | `UnixStream`, `UnixListener`, `PeerCred`, `ShutdownKind`, передача дескрипторов `SCM_RIGHTS` | **partial** — [core-tests/net/unix](https://github.com/verum-lang/verum/tree/main/core-tests/net/unix) |
| DNS | `core.net.dns` | Проводной резолвер RFC 1035 (`Resolver`, `lookup_host`, `lookup_addr`, `DnsRecord`, `DnsError`) | **partial** — [core-tests/net/dns](https://github.com/verum-lang/verum/tree/main/core-tests/net/dns) |
| URL | `core.net.url` | Общий `Url` по RFC 3986, `UrlError`, `percent_encode`, `percent_decode` (Кольцо 2) | **stable** — [core-tests/net/url](https://github.com/verum-lang/verum/tree/main/core-tests/net/url) |
| Типы HTTP | `core.net.http` | `Method`, `StatusCode`, `Version`, `Headers`, `Request`, `Response`, `Cookie`, `HttpUrl`, `HttpClient`, `HttpHandler` | **partial** — [core-tests/net/http](https://github.com/verum-lang/verum/tree/main/core-tests/net/http) |
| Клиент HTTP/1.1 | `core.net.http1_client` | `Http1Client`, реализующий `HttpClient` поверх TCP и TLS 1.3 | **partial** — [core-tests/net/http1_client](https://github.com/verum-lang/verum/tree/main/core-tests/net/http1_client) |
| Парсер HTTP/1.1 | `core.net.http_parser` | Инкрементальный zero-copy `HttpParser`, `HeaderView`, `ChunkedDecoder` | **partial** — [core-tests/net/http_parser](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_parser) |
| Транспорт TLS | `core.net.tls` | `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` поверх TLS 1.3 на чистом Verum | **partial** — [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| Движок TLS 1.3 | [`core.net.tls13`](/ru/docs/stdlib/net/tls/) | Уровень записей RFC 8446, расписание ключей, рукопожатия `ClientSm`/`ServerSm` и сессии `TlsClient`/`TlsServer` с типизированным состоянием на чистом Verum | **partial** — [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| WebSocket | `core.net.websocket` | `WsFrame`, `WsOpcode`, `CloseCode`, `encode`/`decode` по RFC 6455, выведение ключа рукопожатия | **partial** — [core-tests/net/websocket](https://github.com/verum-lang/verum/tree/main/core-tests/net/websocket) |
| HTTP/2 | [`core.net.http2`](/ru/docs/stdlib/http2) | Фреймы RFC 7540 / 9113, HPACK (RFC 7541), конечный автомат потоков, настройки | **partial** — [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| QUIC | [`core.net.quic`](/ru/docs/stdlib/net/quic/) | Транспорт QUIC v1 на чистом Verum (RFC 9000 / 9001 / 9002) | **partial** — [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| HTTP/3 | [`core.net.http3`](/ru/docs/stdlib/net/http3/) / `core.net.h3` | HTTP/3 (RFC 9114) и QPACK (RFC 9204) поверх QUIC на чистом Verum | **partial** — [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| Обратный прокси | [`core.net.proxy`](/ru/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer`, `RateLimiter` | **partial** — [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| Сервер Weft | [`core.net.weft`](/ru/docs/stdlib/net/weft/overview) | Типизированный фреймворк HTTP-сервера, middleware, маршрутизация, обратное давление, SPIFFE | **partial** — [core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft) |
| Завершение и FD | `core.net.shutdown` | `GracefulShutdown`, `ConnectionGuard`, `listen_fds`, помощники активации сокетов | **partial** — [core-tests/net/shutdown](https://github.com/verum-lang/verum/tree/main/core-tests/net/shutdown) |
| Блоки CIDR | `core.net.cidr` | Разбор префиксов IPv4/IPv6 `Cidr`, `CidrSet`, проверка принадлежности и нормализация | **stable** — [core-tests/net/cidr](https://github.com/verum-lang/verum/tree/main/core-tests/net/cidr) |
| HTTP-кэш | `core.net.http_cache` | `CacheControl`, `current_age`, `freshness_lifetime_sec`, `decide` по RFC 9111 | **stable** — [core-tests/net/http_cache](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_cache) |
| Диапазоны HTTP | `core.net.http_range` | `parse_range_header`, `resolve_and_merge`, `encode_content_range` по RFC 9110 | **stable** — [core-tests/net/http_range](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_range) |
| Согласование содержимого | `core.net.content_negotiation` | `parse_accept`, `parse_accept_encoding`, `select_best_media`, `select_best_coding` | **partial** — [core-tests/net/content_negotiation](https://github.com/verum-lang/verum/tree/main/core-tests/net/content_negotiation) |
| Заголовки Link | `core.net.link_header` | `LinkEntry`, `parse`, `find_rel`, `format_link_header` по RFC 8288 | **partial** — [core-tests/net/link_header](https://github.com/verum-lang/verum/tree/main/core-tests/net/link_header) |
| Шаблоны URI | `core.net.uri_template` | `UriTemplate.parse`, `expand`, `TemplateValue` по RFC 6570 | **stable** — [core-tests/net/uri_template](https://github.com/verum-lang/verum/tree/main/core-tests/net/uri_template) |
| Канонический IPv6 | `core.net.ipv6_canonical` | `format_ipv6`, `canonicalize`, `equal_addresses` по RFC 5952 | **partial** — [core-tests/net/ipv6_canonical](https://github.com/verum-lang/verum/tree/main/core-tests/net/ipv6_canonical) |

Два дополнительных внутренних модуля (`public(in core.net)`) поддерживают перечисленные выше транспорты и кодеки без расширения внешнего API: `core.net.header_huffman` реализует общий кодер/декодер Хаффмана по RFC 7541 §5.2, используемый как в HTTP/2 HPACK, так и в HTTP/3 QPACK, а `core.net.readiness` предоставляет неблокирующую футуру готовности дескриптора `AsyncIoReady`, общую для сокетных транспортов.

## Быстрый старт {#quick-start}

Разберите конечную точку IPv4 и URL по RFC 3986 без какого-либо сетевого ввода-вывода (и `core.net.addr`, и `core.net.url` находятся ниже уровня сокетов):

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

## Выбор подходящего уровня {#choosing-the-right-layer}

| Задача | Основные модули | Ключевые типы и точки входа |
|---|---|---|
| Разбор IP, CIDR или URL (без ввода-вывода) | `core.net.addr`, `core.net.cidr`, `core.net.url` | `IpAddr`, `SocketAddr`, `Cidr`, `Url`, `UriTemplate` |
| Сырые сокеты TCP, UDP или домена Unix | `core.net.tcp`, `core.net.udp`, `core.net.unix` | `TcpStream`, `TcpListener`, `UdpSocket`, `UnixStream` |
| Шифрованный транспорт TCP (TLS 1.3) | `core.net.tls` (движок: [`core.net.tls13`](/ru/docs/stdlib/net/tls/)) | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` |
| Исходящий клиент HTTP/1.1 или HTTP/3 | `core.net.http1_client`, [`core.net.http3`](/ru/docs/stdlib/net/http3/) | `Http1Client`, `Http3Client`, `Request`, `Response` |
| Продакшен HTTP-сервер и middleware | [`core.net.weft`](/ru/docs/stdlib/net/weft/overview) | `Router`, `Handler`, `ServiceBuilder`, слои обратного давления и SPIFFE |
| Балансировка нагрузки, проверки работоспособности, отказоустойчивость | [`core.net.proxy`](/ru/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer` |
| Пользовательские драйверы проводных протоколов | [`core.net.http2`](/ru/docs/stdlib/http2), [`core.net.quic`](/ru/docs/stdlib/net/quic/), `core.net.h3`, `core.net.websocket` | Кодеки HPACK/QPACK, транспорт QUIC v1, `WsFrame` |

## Адреса и URL (`addr`, `resolve`, `url`) {#addresses-and-urls-addr-resolve-url}

`core.net.addr` находится в Кольце 1 без зависимости от DNS, чтобы нижние
уровни (маршалинг системных сокетов, сопоставление X.509 SAN) могли
конструировать и инспектировать значения IP, не подтягивая сетевой ввод-вывод.
Разрешение имён хостов через `ToSocketAddrs` находится отдельно в `core.net.resolve`.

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

    // Привяжите порт 0, чтобы ОС выбрала эфемерный порт; with_port сохраняет
    // flowinfo и scope_id IPv6 при применении к SocketAddr IPv6.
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

`core.net.url.Url.parse` возвращает `Maybe.None` из `host()` для URL без
секции полномочий (authority), предоставляет схему в нижнем регистре через
`scheme()` и возвращает `Maybe.None` из `port()`, когда явный порт в URL опущен.
Импортируйте `Url` из `core.net` для общего типа URL по RFC 3986 и `HttpUrl`
для типа URL HTTP-клиента.

## TCP (`core.net.tcp`) {#tcp-core-net-tcp}

`TcpListener` и `TcpStream` — аффинные типы: перемещение дескриптора передаёт
владение, а уничтожение владельца закрывает файловый дескриптор.

```verum
mount core.net.tcp.{TcpListener, TcpStream, Shutdown};
mount core.io.protocols.{Read, Write};
mount core.io.{IoError};

fn echo_once() -> Result<(), IoError> {
    let listener = TcpListener.bind("127.0.0.1:0")?;
    let local = listener.local_addr()?;

    // Подключение с общим монотонным предельным сроком по всем адресам-кандидатам.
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

### Таймаут соединения TCP и владение сокетом {#tcp-connection-timeout-and-socket-ownership}

- `TcpStream.connect_timeout(address, timeout_ms)` принимает любую конечную точку `ToSocketAddrs` и положительный таймаут в миллисекундах. Кандидатные подключения делят один монотонный бюджет. Синхронное разрешение имён также расходует этот бюджет и может вернуться после истечения срока. Успешный вызов возвращает блокирующий поток, поддерживающий `Read` и `Write`.
- `TcpStream.connect_async(address)` и `TcpListener.accept_async()` / `incoming_async()` предоставляют неблокирующую асинхронную поверхность; `TcpListener.incoming()` возвращает итератор `Incoming` (реализующий как `Iterator`, так и `IntoIterator` для прямых циклов `for conn in listener.incoming()`); `TcpStream.read_async(&mut bytes)` и `write_all_bytes(&bytes)` работают с `List<Byte>` и `&[Byte]`.
- `set_read_timeout` и `set_write_timeout` действуют на одно направление за раз. Передайте `Maybe.None`, чтобы сбросить соответствующий таймаут. В Windows таймаут должен помещаться в беззнаковое 32-битное значение в миллисекундах.
- В Linux и macOS `TcpStream.try_clone()` возвращает второй независимо закрываемый дескриптор к той же конечной точке. В Windows `try_clone()` возвращает `IoError` с видом `Unsupported`.
- `as_raw_fd()` заимствует лежащий в основе `FileDesc`. Дублируйте его перед передачей владения другой подсистеме.

## UDP (`core.net.udp`) {#udp-core-net-udp}

`UdpSocket` — аффинный дескриптор сокета для дейтаграмм без установления
соединения (`recv_from`/`send_to`) или с установленным соединением
(`connect`/`recv`/`send`), с управлением многоадресной рассылкой и классом
трафика.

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

Для классификации трафика UDP функции `set_ip_tos` и `set_ipv6_tclass`
запрашивают класс исходящего трафика, а `set_ip_recvtos` и `set_ipv6_recvtclass`
запрашивают вспомогательные данные для входящих дейтаграмм. Всегда проверяйте
возвращаемый `Result`: провайдер сокета может отклонить параметр, и сам по себе
успешный вызов не доказывает, какой класс трафика наблюдал пир. Получатели
многоадресной рассылки настраивают членство в группе через `join_multicast_v4` /
`leave_multicast_v4`, `set_multicast_ttl_v4` и `set_multicast_loop_v4`. Как и
`TcpStream`, `UdpSocket.try_clone()` дублирует дескриптор в Linux и macOS и
возвращает `Unsupported` в Windows.

## DNS (`core.net.dns`) {#dns-core-net-dns}

`core.net.dns` реализует проводной протокол RFC 1035 поверх UDP с откатом на
TCP для усечённых ответов и ограниченным переходом по указателям сжатия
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
        // DnsRecordEntry содержит публичные поля `record: DnsRecord` и `ttl: Int`.
        // record_type() возвращает владеющую строку Text с мнемоникой ("A", "AAAA", "MX", ...).
        let kind = entry.record.record_type();
        print(f"MX record ({kind}, ttl={entry.ttl})");
    }
    Result.Ok(())
}
```

`DnsRecord.record_type()` возвращает владеющий `Text`, содержащий мнемонику
записи (`A`, `AAAA`, `CNAME`, `NS`, `PTR`, `MX`, `TXT`, `SRV`, `SOA`), поэтому
метка остаётся действительной после выхода записи из области видимости.
Асинхронные точки входа: `lookup_host_async`, `lookup_addr_async` и
`resolve_async`.

## Типы HTTP и клиент HTTP/1.1 (`http`, `http1_client`) {#http-types-and-http-1-1-client-http-http1client}

`core.net.http` определяет нейтральные к протоколу типы HTTP (`Method`,
`StatusCode`, `Version`, `Headers`, `Request`, `Response`, `Cookie`, `SameSite`,
`HttpUrl`, `ClientConfig`, `HttpPoolConfig`, `HttpClient`, `HttpHandler`).
`core.net.http1_client.Http1Client` реализует `HttpClient` поверх TCP и TLS 1.3
на чистом Verum.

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

- HTTP-транспорт, реализующий `core.net.http.HttpClient`, может потребить запрос с помощью `request.into_parts()`, получая `(Method, Text, Version, Headers, Maybe<List<Byte>>)`. `Maybe.None` и `Maybe.Some([])` остаются различимыми.
- Клонирование `Cookie` сохраняет его опциональную политику `SameSite`. Cookie без политики опускает этот атрибут в `to_set_cookie_header()`; `SameSite.None`, `SameSite.Lax` и `SameSite.Strict` выводят соответствующие атрибуты `SameSite=`.

## Транспорт TLS {#tls-transport}

`core.net.tls` реализует транспорт TLS 1.3 на чистом Verum поверх
[`core.net.tls13`](/ru/docs/stdlib/net/tls/) (RFC 8446), не требуя внешней
библиотеки TLS на C или отдельного хостового провайдера TLS. `SystemCerts.load()`
загружает доверенные корневые сертификаты из `SSL_CERT_FILE` (если переменная
задана и доступна для чтения) и канонических PEM-хранилищ операционной системы
на macOS, Linux, Windows и FreeBSD.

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

- `TlsStream.connect(tcp, server_name, &config)` поглощает подключённый `TcpStream`, имя хоста SNI и клиентский `TlsConfig`.
- `TlsStream.accept(tcp, &config)` выполняет серверное рукопожатие с использованием конфигурации `TlsConfig.server().with_identity(cert, key)`. `TlsConfig.is_server()` сообщает настроенную роль.
- Для удобства при прямом подключении или приёме соединений `TlsConnector` (`from_config`, `connect(host, port)`) и `TlsAcceptor` (`new(cert, key)`, `accept(tcp)`) оборачивают `TlsConfig`.
- Установленный `TlsStream` предоставляет `local_addr()`, `set_read_timeout()`, `alpn_protocol()`, `negotiated_version()`, `peer_certificate()`, `peer_cert_hash_sha256()`, `export_keying_material(...)` и разгрузку TLS в ядро Linux через `enable_ktls(&mut self)`.
- Адаптеры MySQL и PostgreSQL переключаются на шифрованный ввод-вывод только после успешного рукопожатия. `Server.serve_tls` в Weft принимает TCP-соединения и выполняет серверное рукопожатие TLS 1.3 на чистом Verum до вызова HTTP.

## Потоки домена Unix и передача дескрипторов (`core.net.unix`) {#unix-domain-streams-and-descriptor-passing-core-net-unix}

В Linux и macOS `UnixListener` и `UnixStream` предоставляют локальные потоки
IPC с запросами учётных данных пира у ядра и передачей файловых дескрипторов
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

- Удаляйте путь сокета в файловой системе после закрытия `UnixListener`, если необходимо повторно использовать этот путь.
- `UnixStream.read_async(&mut bytes).await` дописывает данные в `List<Byte>` с зарезервированной ёмкостью и возвращает число добавленных байтов. После вызова пиром `shutdown(ShutdownKind.Write)` чтение возвращает `0`, когда буферизованные байты исчерпаны.
- `stream.peer_cred()` запрашивает ядро и возвращает `PeerCred { pid: Int32, uid: UInt32, gid: UInt32 }`. Отрицательный `pid` означает неизвестный процесс. Для проверок идентичности всегда полагайтесь на `peer_cred()`, а не на записи `PeerCred`, сконструированные приложением.

### Передача файловых дескрипторов (`SCM_RIGHTS`) {#passing-file-descriptors-scmrights}

`send_fds` и `recv_fds` в `core.net.unix` нацелены на 64-битные little-endian
Linux и macOS и возвращают `Result<Int, FdPassingError>` с использованием
`core.sys.common.FileDesc`. Передавайте непустой байтовый срез; каждый вызов
обрабатывает до 4096 байт и 253 дескрипторов.

- `stream.send_fds(buf, fds)` заимствует `&[Byte]` и `&[FileDesc]`; отправитель сохраняет владение. После положительной неполной записи отправьте оставшиеся байты полезной нагрузки без повторения дескрипторов.
- `stream.recv_fds(buf, fds)` пишет в `&mut [Byte]` и добавляет полученные дескрипторы в `&mut List<FileDesc>`. Вызывающий код владеет каждым полученным дескриптором и должен закрыть его ровно один раз. `Result.Ok(0)` означает конец потока.
- Linux устанавливает close-on-exec атомарно при установке полученных дескрипторов. В macOS `recv_fds` устанавливает close-on-exec после получения; сериализуйте вызовы с `fork`/`exec`, чтобы дочерние процессы не могли унаследовать дескрипторы в этом окне. При ошибке приёма извлечённые дескрипторы закрываются, а существующие записи в `fds` остаются нетронутыми, хотя сокет мог потребить байты полезной нагрузки.

| Вариант `FdPassingError` | Значение |
| --- | --- |
| `Os(code)` | Системный вызов завершился ошибкой с платформенным `errno`. |
| `Malformed(message)` | Некорректные входные или управляющие данные, включая пустой байтовый срез или слишком много дескрипторов. |
| `ControlBufferTooSmall { need, have }` | Требуемый и доступный размер буфера вспомогательных данных в байтах; при усечении `need` может быть нижней границей. |
| `NotImplemented(message)` | Целевая платформа не поддерживает передачу дескрипторов. |

:::note{title="Платформенная верификация"}
Проверки на живых сокетах охватывают передачу дескрипторов через
пакетированный интерпретатор macOS. Выполнение на Linux и нативные бинарные
файлы AOT для `SCM_RIGHTS` остаются неверифицированными.
:::

## Фрейминг WebSocket (`core.net.websocket`) {#websocket-framing-core-net-websocket}

`core.net.websocket` реализует проводной фрейминг RFC 6455 и выведение ключа
начального рукопожатия без привязки к конкретному циклу сокета.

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

## Унаследованные слушатели и корректное завершение (`core.net.shutdown`) {#inherited-listeners-and-graceful-shutdown-core-net-shutdown}

`core.net.shutdown` предоставляет `GracefulShutdown` + аффинный
`ConnectionGuard` для отслеживания текущих соединений относительно
`CancellationToken`, а также активацию сокетов в стиле systemd на Linux и macOS.

- Вызывайте `listen_fds()` один раз при запуске до повторного использования дескрипторов или порождения потоков. Функция проверяет `LISTEN_PID` по текущему процессу и разбирает положительное десятичное `LISTEN_FDS` (а также проверяет `LISTEN_PIDFDID` в Linux при наличии), помечая каждый объявленный дескриптор, начиная с fd 3, флагом close-on-exec.
- Вызовите `listen_fd(index)` (с нуля), чтобы получить каждый дескриптор до закрытия любого из них. Переменные окружения сохраняются, поэтому повторные обращения возвращают тот же дескриптор.
- Используйте `tcp_listener_from_raw_fd(fd)` или `unix_listener_from_raw_fd(fd)` внутри блока `unsafe` только тогда, когда вы эксклюзивно владеете `fd` и предотвращаете конкурентное закрытие или замену. Каждая функция проверяет семейство сокета, тип потока и состояние прослушивания, а также включает close-on-exec. При `Result.Err(IoError)` вызывающий код сохраняет владение `fd`. Пути слушателей Unix должны быть корректным UTF-8. Неподдерживаемые платформы возвращают ошибку неподдерживаемой операции.

## Вспомогательные модули RFC {#rfc-helper-modules}

`core.net` поставляет автономные, экономные к выделениям памяти парсеры RFC и
механизмы принятия решений, пригодные для клиентов, серверов, CDN и обратных
прокси:

| Модуль | RFC | Ключевой API |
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
    // 1. Принадлежность CIDR
    let mut allow = CidrSet.new();
    let _ = allow.add_text(&"10.0.0.0/8");
    assert(allow.contains(&IpAddr.v4(10, 42, 0, 1)));

    // 2. Разрешение HTTP Range (RFC 9110 §14)
    if let Result.Ok(rs) = parse_range_header(&"bytes=0-99, 50-199") {
        if let Result.Ok(merged) = resolve_and_merge(&rs, 1000_u64) {
            let hdr = encode_content_range(&merged[0], 1000_u64);
            assert_eq(hdr, "bytes 0-199/1000");
        }
    }

    // 3. Согласование содержимого
    let prefs = parse_accept(&"text/html;q=0.8, application/json;q=1.0");
    let offers: List<Text> = ["text/html", "application/json"];
    assert_eq(select_best_media(&prefs, &offers), Maybe.Some("application/json"));

    // 4. Директивы Cache-Control
    let cc = parse_cache_control(&"public, max-age=60, stale-while-revalidate=30");
    assert_eq(cc.max_age, Maybe.Some(60_u64));

    // 5. Инкрементальный парсер HTTP/1.1-запросов
    let mut parser = HttpParser.request();
    let raw = b"GET /health HTTP/1.1\r\nHost: example.com\r\n\r\n";
    if parser.feed(raw) is ParseProgress.Done { .. } {
        assert_eq(parser.path(raw), b"/health");
    }

    // 6. Заголовок Link (RFC 8288), шаблон URI (RFC 6570), канонический IPv6 (RFC 5952)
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

## См. также {#see-also}

- **[`core.net.tls13`](/ru/docs/stdlib/net/tls/)** — движок протокола TLS 1.3 на чистом Verum (RFC 8446).
- **[`core.net.quic`](/ru/docs/stdlib/net/quic/)** — транспорт QUIC v1 на чистом Verum (RFC 9000 / 9001 / 9002).
- **[`core.net.http3` / `core.net.h3`](/ru/docs/stdlib/net/http3/)** — HTTP/3 и QPACK на чистом Verum (RFC 9114 / 9204).
- **[`core.net.http2`](/ru/docs/stdlib/http2)** — фрейминг HTTP/2, HPACK и конечный автомат потоков на чистом Verum.
- **[`core.net.proxy`](/ru/docs/stdlib/proxy)** — примитивы пула апстримов, проверки работоспособности, балансировщика нагрузки, автоматического выключателя, повторов и ограничителя частоты.
- **[`core.net.weft`](/ru/docs/stdlib/net/weft/overview)** — типизированный фреймворк HTTP-сервера и обратного прокси.
- **[`core.io`](/ru/docs/stdlib/io)** — протоколы `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[`core.async`](/ru/docs/stdlib/async)** — исполнитель и структурированная конкурентность, управляющая сетевым вводом-выводом.
- **[`core.sys`](/ru/docs/stdlib/sys)** — системные вызовы V-LLSI под сетевым стеком.
- **[`core.encoding`](/ru/docs/stdlib/encoding)** — JSON, CBOR, MessagePack, Base64, Base32, hex, PEM, varint, DER.
- **[Примитивы аутентификации `core.security`](/ru/docs/stdlib/security/auth-primitives)** — JWT, COSE, TOTP, хеширование паролей, токены CSPRNG, HPKE, Меркл.
