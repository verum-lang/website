---
sidebar_position: 1
title: net
description: "TCP, UDP, Unix etki alanı soketleri, DNS, HTTP/1.1, HTTP/2, HTTP/3, QUIC, TLS 1.3, WebSocket ve RFC ağ yardımcıları."
status: partial
status_detail: "Şemsiye yeniden dışa aktarımları, URL, CIDR, HTTP önbelleği, HTTP aralığı, URI şablonu ile seçili HTTP/2, HTTP/3, QUIC ve TLS 1.3 yaprak modülleri yorumlayıcı altında kararlıdır; TCP, UDP, Unix, DNS, çözümleme, HTTP, HTTP/1.1 istemcisi, HTTP/2, HTTP/3, QUIC, TLS 1.3 (istemci/sunucu el sıkışma durum makineleri ve tipli-durum oturumları dahil), WebSocket, ters vekil, Weft (şemsiye, H3/TLS ve alt modül başına paketler), kapatma ve içerik uzlaşımı, tam katmanlar arası ve canlı soket denkliği beklenirken kısmi yorumlayıcı kapsamına sahiptir."
locale: "tr"
canonicalId: "stdlib/net"
canonicalSha256: "13000d403518059b"
slug: "/tr/docs/stdlib/net"
---

# `core.net` — Ağ İletişimi {#core-net-networking}

`core.net`, Verum'un etki alanı ağ alt sistemidir (`core/rings.toml` içinde
**Halka 5 — domain**; `core.net.addr` içindeki saf adres değerleri **Halka 1 —
platform** ve `core.net.url` içindeki URL değerleri **Halka 2 — data** düzeyindedir).
Eşzamanlı ve eşzamansız taşıma soketleri, saf Verum DNS çözümleyicisi, saf Verum
TLS 1.3 / QUIC / HTTP/2 / HTTP/3 protokol yığınları, bir HTTP/1.1 istemcisi,
WebSocket çerçeveleme, tanımlayıcı aktarımlı Unix etki alanı soketleri ve RFC
yardımcı ayrıştırıcıları sağlar.

Ağ API'leri doğrudan Verum'un V-LLSI sistem arayüzünü hedefler. Konak
yorumlayıcı işleyicileri konak platform çalışma zamanına devredebilir; üretilen
AOT ağ kodu ise katı libc'siz hedef sınırına (Linux ve FreeBSD'de doğrudan
sistem çağrıları, macOS'ta `libSystem.B.dylib`, Windows'ta
`kernel32.dll`/`ntdll.dll`/Winsock sistem ABI'si) uymak zorundadır. Her iki
yol da aynı API semantiğini uygular. Bkz.
[konak ve AOT bağımlılık gereksinimleri](/tr/docs/architecture/no-libc-architecture).

## Alt modül dizini {#submodule-directory}

Yaygın türleri doğrudan `core.net` üzerinden veya aşağıdaki adanmış alt
modüllerden bağlayın (`mount`).

| Modül | Bağlama yolu | Görev | Uyumluluk |
| --- | --- | --- | --- |
| Şemsiye | `core.net` / `core.net.prelude` | Temel adres, soket, DNS, HTTP ve TLS türlerinin yeniden dışa aktarımları | **stable** — [core-tests/net/mod](https://github.com/verum-lang/verum/tree/main/core-tests/net/mod) |
| Adresler | `core.net.addr` | `IpAddr`, `Ipv4Addr`, `Ipv6Addr`, `SocketAddr`, `SocketAddrV4`, `SocketAddrV6`, `AddrParseError` (Halka 1) | **partial** — [core-tests/net/addr](https://github.com/verum-lang/verum/tree/main/core-tests/net/addr) |
| Çözümleme | `core.net.resolve` | Sayısal sabitler ile DNS konak adları arasında köprü kuran `ToSocketAddrs` protokolü | **partial** — [core-tests/net/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/net/resolve) |
| TCP | `core.net.tcp` | `TcpStream`, `TcpListener`, `Incoming`, `Shutdown` (eşzamanlı + eşzamansız) | **partial** — [core-tests/net/tcp](https://github.com/verum-lang/verum/tree/main/core-tests/net/tcp) |
| UDP | `core.net.udp` | `UdpSocket` datagramları, çoklu yayın (multicast), trafik sınıfı seçenekleri (eşzamanlı + eşzamansız) | **partial** — [core-tests/net/udp](https://github.com/verum-lang/verum/tree/main/core-tests/net/udp) |
| Unix soketleri | `core.net.unix` | `UnixStream`, `UnixListener`, `PeerCred`, `ShutdownKind`, `SCM_RIGHTS` tanımlayıcı aktarımı | **partial** — [core-tests/net/unix](https://github.com/verum-lang/verum/tree/main/core-tests/net/unix) |
| DNS | `core.net.dns` | RFC 1035 tel çözümleyicisi (`Resolver`, `lookup_host`, `lookup_addr`, `DnsRecord`, `DnsError`) | **partial** — [core-tests/net/dns](https://github.com/verum-lang/verum/tree/main/core-tests/net/dns) |
| URL | `core.net.url` | Genel RFC 3986 `Url`, `UrlError`, `percent_encode`, `percent_decode` (Halka 2) | **stable** — [core-tests/net/url](https://github.com/verum-lang/verum/tree/main/core-tests/net/url) |
| HTTP türleri | `core.net.http` | `Method`, `StatusCode`, `Version`, `Headers`, `Request`, `Response`, `Cookie`, `HttpUrl`, `HttpClient`, `HttpHandler` | **partial** — [core-tests/net/http](https://github.com/verum-lang/verum/tree/main/core-tests/net/http) |
| HTTP/1.1 istemcisi | `core.net.http1_client` | TCP ve TLS 1.3 üzerinde `HttpClient` uygulayan `Http1Client` | **partial** — [core-tests/net/http1_client](https://github.com/verum-lang/verum/tree/main/core-tests/net/http1_client) |
| HTTP/1.1 ayrıştırıcısı | `core.net.http_parser` | Sıfır kopyalı artımlı `HttpParser`, `HeaderView`, `ChunkedDecoder` | **partial** — [core-tests/net/http_parser](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_parser) |
| TLS taşıması | `core.net.tls` | Saf Verum TLS 1.3 üzerinde `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` | **partial** — [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| TLS 1.3 motoru | [`core.net.tls13`](/tr/docs/stdlib/net/tls/) | Saf Verum RFC 8446 kayıt katmanı, anahtar çizelgesi, `ClientSm`/`ServerSm` el sıkışmaları ve tipli-durum `TlsClient`/`TlsServer` oturumları | **partial** — [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| WebSocket | `core.net.websocket` | RFC 6455 `WsFrame`, `WsOpcode`, `CloseCode`, `encode`/`decode`, el sıkışma anahtarı türetme | **partial** — [core-tests/net/websocket](https://github.com/verum-lang/verum/tree/main/core-tests/net/websocket) |
| HTTP/2 | [`core.net.http2`](/tr/docs/stdlib/http2) | RFC 7540 / 9113 çerçeveleri, HPACK (RFC 7541), akış FSM'si, ayarlar | **partial** — [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| QUIC | [`core.net.quic`](/tr/docs/stdlib/net/quic/) | Saf Verum QUIC v1 taşıması (RFC 9000 / 9001 / 9002) | **partial** — [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| HTTP/3 | [`core.net.http3`](/tr/docs/stdlib/net/http3/) / `core.net.h3` | QUIC üzerinde saf Verum HTTP/3 (RFC 9114) ve QPACK (RFC 9204) | **partial** — [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| Ters vekil | [`core.net.proxy`](/tr/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer`, `RateLimiter` | **partial** — [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| Weft sunucusu | [`core.net.weft`](/tr/docs/stdlib/net/weft/overview) | Tipli HTTP sunucu çerçevesi, ara katman, yönlendirme, geri basınç, SPIFFE | **partial** — [core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft) |
| Kapatma ve FD'ler | `core.net.shutdown` | `GracefulShutdown`, `ConnectionGuard`, `listen_fds`, soket etkinleştirme yardımcıları | **partial** — [core-tests/net/shutdown](https://github.com/verum-lang/verum/tree/main/core-tests/net/shutdown) |
| CIDR blokları | `core.net.cidr` | `Cidr`, `CidrSet` IPv4/IPv6 ön ek ayrıştırma, kapsama ve normalleştirme | **stable** — [core-tests/net/cidr](https://github.com/verum-lang/verum/tree/main/core-tests/net/cidr) |
| HTTP önbelleği | `core.net.http_cache` | RFC 9111 `CacheControl`, `current_age`, `freshness_lifetime_sec`, `decide` | **stable** — [core-tests/net/http_cache](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_cache) |
| HTTP aralıkları | `core.net.http_range` | RFC 9110 `parse_range_header`, `resolve_and_merge`, `encode_content_range` | **stable** — [core-tests/net/http_range](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_range) |
| İçerik uzlaşımı | `core.net.content_negotiation` | `parse_accept`, `parse_accept_encoding`, `select_best_media`, `select_best_coding` | **partial** — [core-tests/net/content_negotiation](https://github.com/verum-lang/verum/tree/main/core-tests/net/content_negotiation) |
| Bağlantı başlıkları | `core.net.link_header` | RFC 8288 `LinkEntry`, `parse`, `find_rel`, `format_link_header` | **partial** — [core-tests/net/link_header](https://github.com/verum-lang/verum/tree/main/core-tests/net/link_header) |
| URI şablonları | `core.net.uri_template` | RFC 6570 `UriTemplate.parse`, `expand`, `TemplateValue` | **stable** — [core-tests/net/uri_template](https://github.com/verum-lang/verum/tree/main/core-tests/net/uri_template) |
| Kanonik IPv6 | `core.net.ipv6_canonical` | RFC 5952 `format_ipv6`, `canonicalize`, `equal_addresses` | **partial** — [core-tests/net/ipv6_canonical](https://github.com/verum-lang/verum/tree/main/core-tests/net/ipv6_canonical) |

Yukarıdaki taşıma katmanlarını ve kodlayıcı/kod çözücüleri dış API'yi genişletmeden destekleyen iki ek dahili modül (`public(in core.net)`) bulunur. `core.net.header_huffman`, hem HTTP/2 HPACK hem de HTTP/3 QPACK tarafından kullanılan paylaşımlı RFC 7541 §5.2 Huffman kodlayıcı/kod çözücüsünü uygular; `core.net.readiness` ise soket taşımaları tarafından paylaşılan engellemeyen `AsyncIoReady` tanımlayıcı-hazırlık future'ını sağlar.

## Hızlı başlangıç {#quick-start}

Sıfır ağ G/Ç'siyle bir IPv4 uç noktasını ve bir RFC 3986 URL'sini ayrıştırın (hem `core.net.addr` hem de `core.net.url` soket katmanının altında yer alır):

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

## Doğru katmanı seçme {#choosing-the-right-layer}

| Gereksinim | Birincil modül(ler) | Temel türler ve giriş noktaları |
|---|---|---|
| IP, CIDR veya URL ayrıştırma (G/Ç yok) | `core.net.addr`, `core.net.cidr`, `core.net.url` | `IpAddr`, `SocketAddr`, `Cidr`, `Url`, `UriTemplate` |
| Ham TCP, UDP veya Unix etki alanı soketleri | `core.net.tcp`, `core.net.udp`, `core.net.unix` | `TcpStream`, `TcpListener`, `UdpSocket`, `UnixStream` |
| Şifreli TCP taşıması (TLS 1.3) | `core.net.tls` (motor: [`core.net.tls13`](/tr/docs/stdlib/net/tls/)) | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` |
| Giden HTTP/1.1 veya HTTP/3 istemcisi | `core.net.http1_client`, [`core.net.http3`](/tr/docs/stdlib/net/http3/) | `Http1Client`, `Http3Client`, `Request`, `Response` |
| Üretim HTTP sunucusu ve ara katman yazılımı | [`core.net.weft`](/tr/docs/stdlib/net/weft/overview) | `Router`, `Handler`, `ServiceBuilder`, geri basınç ve SPIFFE katmanları |
| Yük dengeleme, sağlık denetimleri, dayanıklılık | [`core.net.proxy`](/tr/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer` |
| Özel tel protokolü sürücüleri | [`core.net.http2`](/tr/docs/stdlib/http2), [`core.net.quic`](/tr/docs/stdlib/net/quic/), `core.net.h3`, `core.net.websocket` | HPACK/QPACK kodekleri, QUIC v1 taşıması, `WsFrame` |

## Adresler ve URL'ler (`addr`, `resolve`, `url`) {#addresses-and-urls-addr-resolve-url}

`core.net.addr`, alt katmanların (sistem soketi düzenleme, X.509 SAN eşleme)
ağ G/Ç'sini çekmeden IP değerleri oluşturabilmesi ve inceleyebilmesi için
DNS bağımlılığı olmaksızın Halka 1'de yaşar. `ToSocketAddrs` aracılığıyla
konak adı çözümlemesi ayrı olarak `core.net.resolve` içinde yer alır.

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

    // İşletim sisteminin geçici bir port seçmesine izin vermek için port 0 bağlayın;
    // with_port, bir IPv6 SocketAddr üzerine uygulandığında IPv6 flowinfo ve scope_id'yi korur.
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

`core.net.url.Url.parse`, yetki (authority) bölümü olmayan URL'ler için
`host()` yönteminden `Maybe.None` döndürür, küçük harfli şemasını `scheme()`
aracılığıyla sunar ve URL açık bir port belirtmediğinde `port()` yönteminden
`Maybe.None` döndürür. Genel RFC 3986 URL türü için `Url`, HTTP istemcisinin
URL türü için `HttpUrl` türlerini `core.net` üzerinden bağlayın (`mount`).

## TCP (`core.net.tcp`) {#tcp-core-net-tcp}

`TcpListener` ve `TcpStream` afin türlerdir: bir tutamacı taşımak sahipliği
aktarır ve sahibini düşürmek dosya tanımlayıcısını kapatır.

```verum
mount core.net.tcp.{TcpListener, TcpStream, Shutdown};
mount core.io.protocols.{Read, Write};
mount core.io.{IoError};

fn echo_once() -> Result<(), IoError> {
    let listener = TcpListener.bind("127.0.0.1:0")?;
    let local = listener.local_addr()?;

    // Tüm aday uç noktalar arasında paylaşılan monotonik son tarihle bağlan.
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

### TCP bağlantı zaman aşımı ve soket sahipliği {#tcp-connection-timeout-and-socket-ownership}

- `TcpStream.connect_timeout(address, timeout_ms)`, herhangi bir `ToSocketAddrs` uç noktasını ve milisaniye cinsinden pozitif bir zaman aşımını kabul eder. Aday bağlantılar tek bir monotonik bütçeyi paylaşır. Eşzamanlı ad çözümleme de bütçeyi tüketir ve son tarihten sonra dönebilir. Başarılı bir çağrı `Read` ve `Write` destekleyen engelleyici bir akış döndürür.
- `TcpStream.connect_async(address)` ve `TcpListener.accept_async()` / `incoming_async()` engellemeyen eşzamansız yüzeyi sunar; `TcpListener.incoming()` bir `Incoming` yineleyicisi döndürür (doğrudan `for conn in listener.incoming()` döngüleri için hem `Iterator` hem de `IntoIterator` uygular); `TcpStream.read_async(&mut bytes)` ve `write_all_bytes(&bytes)`, `List<Byte>` ve `&[Byte]` ile çalışır.
- `set_read_timeout` ve `set_write_timeout` aynı anda yalnızca bir yönü etkiler. O zaman aşımını temizlemek için `Maybe.None` geçirin. Windows üzerinde zaman aşımı işaretsiz 32 bitlik milisaniye değerine sığmalıdır.
- Linux ve macOS üzerinde `TcpStream.try_clone()`, aynı uç noktaya bağımsız olarak kapatılabilen ikinci bir tutamaç döndürür. Windows üzerinde `try_clone()`, `Unsupported` türünde bir `IoError` döndürür.
- `as_raw_fd()`, alttaki `FileDesc` değerini ödünç alır. Sahipliği başka bir alt sisteme devretmeden önce onu çoğaltın.

## UDP (`core.net.udp`) {#udp-core-net-udp}

`UdpSocket`, çoklu yayın ve trafik sınıfı denetimleriyle bağlantısız
(`recv_from`/`send_to`) veya bağlantılı (`connect`/`recv`/`send`) datagramlar
için afin bir soket tutamacıdır.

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

UDP trafik sınıflandırması için `set_ip_tos` ve `set_ipv6_tclass` giden
bir trafik sınıfı isterken, `set_ip_recvtos` ve `set_ipv6_recvtclass` gelen
datagramlar için yardımcı veri ister. Döndürülen `Result` değerini her zaman
inceleyin: bir soket sağlayıcısı bir seçeneği reddedebilir ve tek başına
başarılı bir çağrı bir eşin hangi trafik sınıfını gözlemlediğini kanıtlayamaz.
Çoklu yayın alıcıları grup üyeliğini `join_multicast_v4` / `leave_multicast_v4`,
`set_multicast_ttl_v4` ve `set_multicast_loop_v4` ile yapılandırır.
`TcpStream` gibi `UdpSocket.try_clone()` da Linux ve macOS üzerinde tutamacı
çoğaltır ve Windows üzerinde `Unsupported` döndürür.

## DNS (`core.net.dns`) {#dns-core-net-dns}

`core.net.dns`, kesilmiş yanıtlar için TCP geri dönüşü ve sınırlı sıkıştırma
işaretçisi izleme (`DNS_MAX_POINTER_DEPTH = 16`) ile UDP üzerinden RFC 1035
tel protokolünü uygular.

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
        // DnsRecordEntry genel `record: DnsRecord` ve `ttl: Int` alanlarına sahiptir.
        // record_type() sahiplenilmiş bir Text anımsatıcısı ("A", "AAAA", "MX", ...) döndürür.
        let kind = entry.record.record_type();
        print(f"MX record ({kind}, ttl={entry.ttl})");
    }
    Result.Ok(())
}
```

`DnsRecord.record_type()`, kayıt anımsatıcısını (`A`, `AAAA`, `CNAME`, `NS`,
`PTR`, `MX`, `TXT`, `SRV`, `SOA`) içeren sahiplenilmiş bir `Text` döndürür;
böylece etiket kayıt kapsam dışına çıktıktan sonra da geçerli kalır. Eşzamansız
giriş noktaları `lookup_host_async`, `lookup_addr_async` ve `resolve_async`
işlevleridir.

## HTTP türleri ve HTTP/1.1 istemcisi (`http`, `http1_client`) {#http-types-and-http-1-1-client-http-http1client}

`core.net.http` protokolden bağımsız HTTP türlerini (`Method`, `StatusCode`,
`Version`, `Headers`, `Request`, `Response`, `Cookie`, `SameSite`, `HttpUrl`,
`ClientConfig`, `HttpPoolConfig`, `HttpClient`, `HttpHandler`) tanımlar.
`core.net.http1_client.Http1Client`, TCP ve saf Verum TLS 1.3 üzerinden
`HttpClient` uygular.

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

- `core.net.http.HttpClient` uygulayan bir HTTP taşıması, bir isteği `request.into_parts()` ile tüketerek `(Method, Text, Version, Headers, Maybe<List<Byte>>)` üretebilir. `Maybe.None` ve `Maybe.Some([])` ayırt edilebilir kalır.
- Bir `Cookie` klonlamak isteğe bağlı `SameSite` ilkesini korur. İlkesi olmayan bir çerez `to_set_cookie_header()` çıktısından özniteliği çıkarır; `SameSite.None`, `SameSite.Lax` ve `SameSite.Strict` karşılık gelen `SameSite=` özniteliklerini yayar.

## TLS taşıması {#tls-transport}

`core.net.tls`, harici bir C TLS kütüphanesi veya ayrı bir konak TLS
sağlayıcısı gerektirmeden [`core.net.tls13`](/tr/docs/stdlib/net/tls/) (RFC 8446)
üzerinde saf Verum ile TLS 1.3 taşıması uygular. `SystemCerts.load()`, güvenilen
kök sertifikaları `SSL_CERT_FILE` (ayarlanmış ve okunabilir olduğunda) ile
macOS, Linux, Windows ve FreeBSD üzerindeki işletim sisteminin kanonik PEM
paketlerinden yükler.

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

- `TlsStream.connect(tcp, server_name, &config)` bağlı bir `TcpStream`, bir SNI konak adı ve bir istemci `TlsConfig` tüketir.
- `TlsStream.accept(tcp, &config)` bir `TlsConfig.server().with_identity(cert, key)` yapılandırması kullanarak sunucu el sıkışmasını gerçekleştirir. `TlsConfig.is_server()` yapılandırılan rolü bildirir.
- Doğrudan bağlanırken veya kabul ederken kolaylık sağlamak için `TlsConnector` (`from_config`, `connect(host, port)`) ve `TlsAcceptor` (`new(cert, key)`, `accept(tcp)`) `TlsConfig` değerini sarar.
- Kurulmuş bir `TlsStream`, `local_addr()`, `set_read_timeout()`, `alpn_protocol()`, `negotiated_version()`, `peer_certificate()`, `peer_cert_hash_sha256()`, `export_keying_material(...)` ve `enable_ktls(&mut self)` aracılığıyla Linux çekirdek TLS boşaltması (offload) sunar.
- MySQL ve PostgreSQL bağdaştırıcıları şifreli G/Ç'ye yalnızca el sıkışma başarılı olduktan sonra geçer. Weft'in `Server.serve_tls` yöntemi TCP bağlantılarını kabul eder ve HTTP çağırmadan önce saf Verum TLS 1.3 sunucu el sıkışmasını çalıştırır.

## Unix etki alanı akışları ve tanımlayıcı aktarımı (`core.net.unix`) {#unix-domain-streams-and-descriptor-passing-core-net-unix}

Linux ve macOS üzerinde `UnixListener` ve `UnixStream`, çekirdek eş-kimlik
sorguları ve `SCM_RIGHTS` dosya tanımlayıcısı aktarımıyla yerel IPC akışları
sağlar.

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

- Bu yolu yeniden kullanmanız gerekiyorsa `UnixListener` kapatıldıktan sonra dosya sistemi soketinin yol adını kaldırın.
- `UnixStream.read_async(&mut bytes).await`, ayrılmış kapasiteye sahip bir `List<Byte>` sonuna ekler ve eklenen bayt sayısını döndürür. Eş `shutdown(ShutdownKind.Write)` çağırdıktan sonra arabellekteki baytlar boşaltıldığında okuma `0` döndürür.
- `stream.peer_cred()` çekirdeği sorgular ve bir `PeerCred { pid: Int32, uid: UInt32, gid: UInt32 }` döndürür. Negatif bir `pid` bilinmeyen bir süreci gösterir. Kimlik denetimleri için uygulama tarafından oluşturulmuş `PeerCred` kayıtları yerine her zaman `peer_cred()` kullanın.

### Dosya tanımlayıcılarını aktarma (`SCM_RIGHTS`) {#passing-file-descriptors-scmrights}

`core.net.unix` içindeki `send_fds` ve `recv_fds`, küçük sonlu 64 bit Linux ve
macOS'u hedefler ve `core.sys.common.FileDesc` kullanarak `Result<Int, FdPassingError>`
döndürür. Boş olmayan bir bayt dilimi sağlayın; her çağrı en fazla 4096 bayt
ve 253 tanımlayıcı işler.

- `stream.send_fds(buf, fds)` `&[Byte]` ve `&[FileDesc]` ödünç alır; gönderici sahipliği korur. Pozitif bir kısa yazmadan sonra tanımlayıcıları tekrarlamadan kalan yük baytlarını gönderin.
- `stream.recv_fds(buf, fds)` `&mut [Byte]` içine yazar ve alınan tanımlayıcıları `&mut List<FileDesc>` sonuna ekler. Çağıran alınan her tanımlayıcının sahibidir ve onu tam olarak bir kez kapatmalıdır. `Result.Ok(0)` akış sonunu gösterir.
- Linux, alınan tanımlayıcıları kurarken close-on-exec bayrağını atomik olarak ayarlar. macOS üzerinde `recv_fds` alımdan sonra close-on-exec ayarlar; alt süreçlerin bu pencerede tanımlayıcıları miras alamaması için çağrıları `fork`/`exec` ile sıralayın. Bir alım hatasında, kurtarılan tanımlayıcılar kapatılır ve `fds` içindeki mevcut girdilere dokunulmaz, ancak soket yük baytlarını tüketmiş olabilir.

| `FdPassingError` varyantı | Anlam |
| --- | --- |
| `Os(code)` | Bir sistem çağrısı platformun `errno` değeriyle başarısız oldu. |
| `Malformed(message)` | Boş bir bayt dilimi veya çok fazla tanımlayıcı dahil geçersiz girdi ya da denetim verisi. |
| `ControlBufferTooSmall { need, have }` | Bayt cinsinden gerekli ve kullanılabilir yardımcı arabellek alanı; kesilme durumunda `need` bir alt sınır olabilir. |
| `NotImplemented(message)` | Hedef platform tanımlayıcı aktarımı desteğinden yoksun. |

:::note{title="Platform doğrulaması"}
Canlı soket denetimleri paketlenmiş macOS yorumlayıcısı üzerinden tanımlayıcı
aktarımını kapsar. Linux yürütmesi ve yerel AOT ikili dosyaları `SCM_RIGHTS`
açısından doğrulanmamış (unverified) olarak kalmaktadır.
:::

## WebSocket çerçeveleme (`core.net.websocket`) {#websocket-framing-core-net-websocket}

`core.net.websocket`, belirli bir soket döngüsüne bağlanmadan RFC 6455 tel
çerçevelemesini ve açılış el sıkışması anahtarı türetmesini uygular.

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

## Miras alınan dinleyiciler ve zarif kapatma (`core.net.shutdown`) {#inherited-listeners-and-graceful-shutdown-core-net-shutdown}

`core.net.shutdown`, bir `CancellationToken` karşısında uçuş halindeki
bağlantıları izlemek için `GracefulShutdown` + afin `ConnectionGuard` ile
birlikte Linux ve macOS üzerinde systemd tarzı soket etkinleştirmesi sağlar.

- Tanımlayıcıları yeniden kullanmadan veya iş parçacığı başlatmadan önce başlangıçta `listen_fds()` işlevini bir kez çağırın. `LISTEN_PID` değerini geçerli sürece göre denetler ve pozitif ondalık `LISTEN_FDS` değerini ayrıştırır (ve sağlandığında Linux'ta `LISTEN_PIDFDID` doğrular), fd 3'ten başlayarak duyurulan her tanımlayıcıyı close-on-exec olarak işaretler.
- Herhangi birini kapatmadan önce her tanımlayıcıyı almak için `listen_fd(index)` (sıfır tabanlı) çağırın. Ortam korunur; böylece yinelenen aramalar aynı tanımlayıcıyı döndürür.
- `fd` üzerinde münhasır sahipliğiniz olduğunda ve eşzamanlı kapatma veya değiştirmeyi engellediğinizde yalnızca bir `unsafe` bloğu içinde `tcp_listener_from_raw_fd(fd)` veya `unix_listener_from_raw_fd(fd)` kullanın. Her işlev soket ailesini, akış türünü ve dinleme durumunu doğrular ve close-on-exec'i etkinleştirir. `Result.Err(IoError)` durumunda çağıran `fd` sahipliğini korur. Unix dinleyici yolları geçerli UTF-8 olmalıdır. Desteklenmeyen platformlar desteklenmeyen-işlem hatası döndürür.

## RFC yardımcı modülleri {#rfc-helper-modules}

`core.net`, istemcilerde, sunucularda, CDN'lerde ve ters vekillerde
kullanılabilen bağımsız, tahsis disiplinli RFC ayrıştırıcıları ve karar
motorları sunar:

| Modül | RFC | Temel API |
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
    // 1. CIDR kapsama
    let mut allow = CidrSet.new();
    let _ = allow.add_text(&"10.0.0.0/8");
    assert(allow.contains(&IpAddr.v4(10, 42, 0, 1)));

    // 2. HTTP Range çözümleme (RFC 9110 §14)
    if let Result.Ok(rs) = parse_range_header(&"bytes=0-99, 50-199") {
        if let Result.Ok(merged) = resolve_and_merge(&rs, 1000_u64) {
            let hdr = encode_content_range(&merged[0], 1000_u64);
            assert_eq(hdr, "bytes 0-199/1000");
        }
    }

    // 3. İçerik uzlaşımı
    let prefs = parse_accept(&"text/html;q=0.8, application/json;q=1.0");
    let offers: List<Text> = ["text/html", "application/json"];
    assert_eq(select_best_media(&prefs, &offers), Maybe.Some("application/json"));

    // 4. Cache-Control yönergeleri
    let cc = parse_cache_control(&"public, max-age=60, stale-while-revalidate=30");
    assert_eq(cc.max_age, Maybe.Some(60_u64));

    // 5. Artımlı HTTP/1.1 istek ayrıştırıcısı
    let mut parser = HttpParser.request();
    let raw = b"GET /health HTTP/1.1\r\nHost: example.com\r\n\r\n";
    if parser.feed(raw) is ParseProgress.Done { .. } {
        assert_eq(parser.path(raw), b"/health");
    }

    // 6. Link başlığı (RFC 8288), URI şablonu (RFC 6570), kanonik IPv6 (RFC 5952)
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

## Ayrıca bkz. {#see-also}

- **[`core.net.tls13`](/tr/docs/stdlib/net/tls/)** — saf Verum TLS 1.3 protokol motoru (RFC 8446).
- **[`core.net.quic`](/tr/docs/stdlib/net/quic/)** — saf Verum QUIC v1 taşıması (RFC 9000 / 9001 / 9002).
- **[`core.net.http3` / `core.net.h3`](/tr/docs/stdlib/net/http3/)** — saf Verum HTTP/3 ve QPACK (RFC 9114 / 9204).
- **[`core.net.http2`](/tr/docs/stdlib/http2)** — saf Verum HTTP/2 çerçeveleme, HPACK ve akış durum makinesi.
- **[`core.net.proxy`](/tr/docs/stdlib/proxy)** — yukarı akış havuzu, sağlık denetimi, yük dengeleyici, devre kesici, yeniden deneme ve hız sınırlayıcı ilkelleri.
- **[`core.net.weft`](/tr/docs/stdlib/net/weft/overview)** — tipli HTTP sunucusu ve ters vekil çerçevesi.
- **[`core.io`](/tr/docs/stdlib/io)** — `Read`/`Write`/`AsyncRead`/`AsyncWrite` protokolleri.
- **[`core.async`](/tr/docs/stdlib/async)** — ağ G/Ç'sini yürüten yürütücü ve yapısal eşzamanlılık.
- **[`core.sys`](/tr/docs/stdlib/sys)** — ağ yığınının altındaki V-LLSI sistem çağrıları.
- **[`core.encoding`](/tr/docs/stdlib/encoding)** — JSON, CBOR, MessagePack, Base64, Base32, hex, PEM, varint, DER.
- **[`core.security` kimlik doğrulama ilkelleri](/tr/docs/stdlib/security/auth-primitives)** — JWT, COSE, TOTP, parola özetleme, CSPRNG belirteçleri, HPKE, Merkle.
