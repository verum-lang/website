---
sidebar_position: 1
title: net
description: "TCP, UDP, Unix 도메인 소켓, DNS, HTTP/1.1, HTTP/2, HTTP/3, QUIC, TLS 1.3, WebSocket 및 RFC 네트워킹 헬퍼."
status: partial
status_detail: "통합 재내보내기, URL, CIDR, HTTP 캐시, HTTP 범위, URI 템플릿 및 일부 HTTP/2, HTTP/3, QUIC, TLS 1.3 리프 모듈은 인터프리터에서 stable 상태입니다. TCP, UDP, Unix, DNS, 이름 해석, HTTP, HTTP/1.1 클라이언트, HTTP/2, HTTP/3, QUIC, TLS 1.3(클라이언트/서버 핸드셰이크 상태 머신 및 타입 상태 세션 포함), WebSocket, 리버스 프록시, Weft(통합, H3/TLS 및 하위 모듈별 스위트), 종료 및 콘텐츠 협상은 전체 계층 간 및 실제 소켓 동등성이 확보될 때까지 partial 인터프리터 커버리지를 가집니다."
locale: "ko"
canonicalId: "stdlib/net"
canonicalSha256: "43c17b4af6490545"
slug: "/ko/docs/stdlib/net"
---

# `core.net` — 네트워킹 {#core-net-networking}

`core.net`은 Verum의 도메인 네트워킹 서브시스템(`core/rings.toml`의 **Ring 5 — domain**이며,
순수 주소 값은 `core.net.addr`의 **Ring 1 — platform**에, URL 값은 `core.net.url`의
**Ring 2 — data**에 위치함)입니다. 동기 및 비동기 전송 소켓, 순수 Verum DNS 리졸버,
순수 Verum TLS 1.3 / QUIC / HTTP/2 / HTTP/3 프로토콜 스택, HTTP/1.1 클라이언트,
WebSocket 프레이밍, 디스크립터 전달이 가능한 Unix 도메인 소켓 및 RFC 유틸리티 파서를 제공합니다.

네트워크 API는 Verum의 V-LLSI 시스템 인터페이스를 직접 대상으로 합니다. 호스트 인터프리터
핸들러는 호스트 플랫폼 런타임을 통해 위임할 수 있지만, 생성된 AOT 네트워킹은 엄격한
libc 비의존 대상 경계(Linux와 FreeBSD에서는 직접 시스템 콜, macOS에서는 `libSystem.B.dylib`,
Windows에서는 `kernel32.dll`/`ntdll.dll`/Winsock 시스템 ABI)를 준수해야 합니다. 두 경로 모두
동일한 API 의미론을 구현합니다. [호스트 및 AOT 의존성 요구 사항](/ko/docs/architecture/no-libc-architecture)을
참조하십시오.

## 하위 모듈 디렉터리 {#submodule-directory}

공통 타입은 `core.net`에서 직접 마운트하거나 아래의 전용 하위 모듈에서 마운트하십시오.

| 모듈 | 마운트 경로 | 역할 | 적합성 |
| --- | --- | --- | --- |
| 통합 모듈 | `core.net` / `core.net.prelude` | 핵심 주소, 소켓, DNS, HTTP 및 TLS 타입 재내보내기 | **stable** — [core-tests/net/mod](https://github.com/verum-lang/verum/tree/main/core-tests/net/mod) |
| 주소 | `core.net.addr` | `IpAddr`, `Ipv4Addr`, `Ipv6Addr`, `SocketAddr`, `SocketAddrV4`, `SocketAddrV6`, `AddrParseError` (Ring 1) | **partial** — [core-tests/net/addr](https://github.com/verum-lang/verum/tree/main/core-tests/net/addr) |
| 이름 해석 | `core.net.resolve` | 숫자 리터럴과 DNS 호스트명을 연결하는 `ToSocketAddrs` 프로토콜 | **partial** — [core-tests/net/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/net/resolve) |
| TCP | `core.net.tcp` | `TcpStream`, `TcpListener`, `Incoming`, `Shutdown` (동기 + 비동기) | **partial** — [core-tests/net/tcp](https://github.com/verum-lang/verum/tree/main/core-tests/net/tcp) |
| UDP | `core.net.udp` | `UdpSocket` 데이터그램, 멀티캐스트, 트래픽 클래스 옵션 (동기 + 비동기) | **partial** — [core-tests/net/udp](https://github.com/verum-lang/verum/tree/main/core-tests/net/udp) |
| Unix 소켓 | `core.net.unix` | `UnixStream`, `UnixListener`, `PeerCred`, `ShutdownKind`, `SCM_RIGHTS` 디스크립터 전달 | **partial** — [core-tests/net/unix](https://github.com/verum-lang/verum/tree/main/core-tests/net/unix) |
| DNS | `core.net.dns` | RFC 1035 와이어 리졸버 (`Resolver`, `lookup_host`, `lookup_addr`, `DnsRecord`, `DnsError`) | **partial** — [core-tests/net/dns](https://github.com/verum-lang/verum/tree/main/core-tests/net/dns) |
| URL | `core.net.url` | 범용 RFC 3986 `Url`, `UrlError`, `percent_encode`, `percent_decode` (Ring 2) | **stable** — [core-tests/net/url](https://github.com/verum-lang/verum/tree/main/core-tests/net/url) |
| HTTP 타입 | `core.net.http` | `Method`, `StatusCode`, `Version`, `Headers`, `Request`, `Response`, `Cookie`, `HttpUrl`, `HttpClient`, `HttpHandler` | **partial** — [core-tests/net/http](https://github.com/verum-lang/verum/tree/main/core-tests/net/http) |
| HTTP/1.1 클라이언트 | `core.net.http1_client` | TCP 및 TLS 1.3 위에서 `HttpClient`를 구현하는 `Http1Client` | **partial** — [core-tests/net/http1_client](https://github.com/verum-lang/verum/tree/main/core-tests/net/http1_client) |
| HTTP/1.1 파서 | `core.net.http_parser` | 제로 카피 증분 `HttpParser`, `HeaderView`, `ChunkedDecoder` | **partial** — [core-tests/net/http_parser](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_parser) |
| TLS 전송 | `core.net.tls` | 순수 Verum TLS 1.3 기반 `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` | **partial** — [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| TLS 1.3 엔진 | [`core.net.tls13`](/ko/docs/stdlib/net/tls/) | 순수 Verum RFC 8446 레코드 계층, 키 스케줄, `ClientSm`/`ServerSm` 핸드셰이크 및 타입 상태 `TlsClient`/`TlsServer` 세션 | **partial** — [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| WebSocket | `core.net.websocket` | RFC 6455 `WsFrame`, `WsOpcode`, `CloseCode`, `encode`/`decode`, 핸드셰이크 키 유도 | **partial** — [core-tests/net/websocket](https://github.com/verum-lang/verum/tree/main/core-tests/net/websocket) |
| HTTP/2 | [`core.net.http2`](/ko/docs/stdlib/http2) | RFC 7540 / 9113 프레임, HPACK (RFC 7541), 스트림 FSM, 설정 | **partial** — [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| QUIC | [`core.net.quic`](/ko/docs/stdlib/net/quic/) | 순수 Verum QUIC v1 전송 (RFC 9000 / 9001 / 9002) | **partial** — [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| HTTP/3 | [`core.net.http3`](/ko/docs/stdlib/net/http3/) / `core.net.h3` | QUIC 기반 순수 Verum HTTP/3 (RFC 9114) 및 QPACK (RFC 9204) | **partial** — [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| 리버스 프록시 | [`core.net.proxy`](/ko/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer`, `RateLimiter` | **partial** — [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| Weft 서버 | [`core.net.weft`](/ko/docs/stdlib/net/weft/overview) | 타입 지정 HTTP 서버 프레임워크, 미들웨어, 라우팅, 백프레셔, SPIFFE | **partial** — [core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft) |
| 종료 및 FD | `core.net.shutdown` | `GracefulShutdown`, `ConnectionGuard`, `listen_fds`, 소켓 활성화 헬퍼 | **partial** — [core-tests/net/shutdown](https://github.com/verum-lang/verum/tree/main/core-tests/net/shutdown) |
| CIDR 블록 | `core.net.cidr` | `Cidr`, `CidrSet` IPv4/IPv6 접두사 파싱, 포함 여부 및 정규화 | **stable** — [core-tests/net/cidr](https://github.com/verum-lang/verum/tree/main/core-tests/net/cidr) |
| HTTP 캐시 | `core.net.http_cache` | RFC 9111 `CacheControl`, `current_age`, `freshness_lifetime_sec`, `decide` | **stable** — [core-tests/net/http_cache](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_cache) |
| HTTP 범위 | `core.net.http_range` | RFC 9110 `parse_range_header`, `resolve_and_merge`, `encode_content_range` | **stable** — [core-tests/net/http_range](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_range) |
| 콘텐츠 협상 | `core.net.content_negotiation` | `parse_accept`, `parse_accept_encoding`, `select_best_media`, `select_best_coding` | **partial** — [core-tests/net/content_negotiation](https://github.com/verum-lang/verum/tree/main/core-tests/net/content_negotiation) |
| Link 헤더 | `core.net.link_header` | RFC 8288 `LinkEntry`, `parse`, `find_rel`, `format_link_header` | **partial** — [core-tests/net/link_header](https://github.com/verum-lang/verum/tree/main/core-tests/net/link_header) |
| URI 템플릿 | `core.net.uri_template` | RFC 6570 `UriTemplate.parse`, `expand`, `TemplateValue` | **stable** — [core-tests/net/uri_template](https://github.com/verum-lang/verum/tree/main/core-tests/net/uri_template) |
| IPv6 정규화 | `core.net.ipv6_canonical` | RFC 5952 `format_ipv6`, `canonicalize`, `equal_addresses` | **partial** — [core-tests/net/ipv6_canonical](https://github.com/verum-lang/verum/tree/main/core-tests/net/ipv6_canonical) |

외부 API를 확장하지 않으면서 위의 전송 계층과 코덱을 지원하는 두 개의 추가 내부 모듈(`public(in core.net)`)이 있습니다. `core.net.header_huffman`은 HTTP/2 HPACK과 HTTP/3 QPACK 모두가 사용하는 공유 RFC 7541 §5.2 허프만 인코더/디코더를 구현하며, `core.net.readiness`는 소켓 전송 계층이 공유하는 논블로킹 `AsyncIoReady` 디스크립터 준비 상태 퓨처(future)를 제공합니다.

## 빠른 시작 {#quick-start}

네트워크 I/O 없이 IPv4 엔드포인트와 RFC 3986 URL을 파싱합니다(`core.net.addr`과 `core.net.url`은 모두 소켓 계층 아래에 위치합니다):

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

## 적절한 계층 선택하기 {#choosing-the-right-layer}

| 필요한 기능 | 주요 모듈 | 핵심 타입 및 진입점 |
|---|---|---|
| IP, CIDR 또는 URL 파싱 (I/O 없음) | `core.net.addr`, `core.net.cidr`, `core.net.url` | `IpAddr`, `SocketAddr`, `Cidr`, `Url`, `UriTemplate` |
| 원시 TCP, UDP 또는 Unix 도메인 소켓 | `core.net.tcp`, `core.net.udp`, `core.net.unix` | `TcpStream`, `TcpListener`, `UdpSocket`, `UnixStream` |
| 암호화된 TCP 전송 (TLS 1.3) | `core.net.tls` (엔진: [`core.net.tls13`](/ko/docs/stdlib/net/tls/)) | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` |
| 아웃바운드 HTTP/1.1 또는 HTTP/3 클라이언트 | `core.net.http1_client`, [`core.net.http3`](/ko/docs/stdlib/net/http3/) | `Http1Client`, `Http3Client`, `Request`, `Response` |
| 프로덕션 HTTP 서버 및 미들웨어 | [`core.net.weft`](/ko/docs/stdlib/net/weft/overview) | `Router`, `Handler`, `ServiceBuilder`, 배압 및 SPIFFE 레이어 |
| 로드 밸런싱, 상태 확인, 복원력 | [`core.net.proxy`](/ko/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer` |
| 커스텀 와이어 프로토콜 드라이버 | [`core.net.http2`](/ko/docs/stdlib/http2), [`core.net.quic`](/ko/docs/stdlib/net/quic/), `core.net.h3`, `core.net.websocket` | HPACK/QPACK 코덱, QUIC v1 전송, `WsFrame` |

## 주소 및 URL (`addr`, `resolve`, `url`) {#addresses-and-urls-addr-resolve-url}

`core.net.addr`은 DNS에 대한 의존성 없이 Ring 1에 위치하므로 하위 계층(시스템 소켓 마샬링, X.509 SAN 매칭)이 네트워킹 I/O를 끌어오지 않고도 IP 값을 생성하고 검사할 수 있습니다. `ToSocketAddrs`를 통한 호스트명 해석은 `core.net.resolve`에 별도로 위치합니다.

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

    // OS가 임시 포트를 선택하도록 포트 0을 바인딩합니다. with_port는 IPv6 SocketAddr에
    // 적용될 때 IPv6 flowinfo와 scope_id를 보존합니다.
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

`core.net.url.Url.parse`는 authority가 없는 URL에 대해 `host()`에서 `Maybe.None`을 반환하고, `scheme()`을 통해 소문자 스킴을 노출하며, URL에 명시적 포트가 생략된 경우 `port()`에서 `Maybe.None`을 반환합니다. 일반 RFC 3986 URL 타입은 `core.net`에서 `Url`을, HTTP 클라이언트 URL 타입은 `HttpUrl`을 마운트하십시오.

## TCP (`core.net.tcp`) {#tcp-core-net-tcp}

`TcpListener`와 `TcpStream`은 아핀(affine) 타입입니다. 핸들을 이동하면 소유권이 이전되며, 소유자를 드롭하면 파일 디스크립터가 닫힙니다.

```verum
mount core.net.tcp.{TcpListener, TcpStream, Shutdown};
mount core.io.protocols.{Read, Write};
mount core.io.{IoError};

fn echo_once() -> Result<(), IoError> {
    let listener = TcpListener.bind("127.0.0.1:0")?;
    let local = listener.local_addr()?;

    // 모든 후보 엔드포인트 전반에 걸쳐 공유되는 단조(monotonic) 데드라인으로 연결합니다.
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

### TCP 연결 타임아웃 및 소켓 소유권 {#tcp-connection-timeout-and-socket-ownership}

- `TcpStream.connect_timeout(address, timeout_ms)`는 모든 `ToSocketAddrs` 엔드포인트와 밀리초 단위의 양수 타임아웃을 받습니다. 후보 연결들은 하나의 단조(monotonic) 예산을 공유합니다. 동기 이름 해석 역시 이 예산을 소비하며 데드라인 이후에 반환될 수 있습니다. 호출이 성공하면 `Read`와 `Write`를 지원하는 블로킹 스트림을 반환합니다.
- `TcpStream.connect_async(address)`와 `TcpListener.accept_async()` / `incoming_async()`는 논블로킹 비동기 표면을 노출하며, `TcpListener.incoming()`은 `Incoming` 이터레이터(직접적인 `for conn in listener.incoming()` 루프를 위해 `Iterator`와 `IntoIterator`를 모두 구현)를 반환하고, `TcpStream.read_async(&mut bytes)`와 `write_all_bytes(&bytes)`는 `List<Byte>` 및 `&[Byte]`와 함께 동작합니다.
- `set_read_timeout`과 `set_write_timeout`은 한 번에 한 방향에만 영향을 미칩니다. 해당 타임아웃을 해제하려면 `Maybe.None`을 전달하십시오. Windows에서는 타임아웃이 부호 없는 32비트 밀리초 값에 들어가야 합니다.
- Linux와 macOS에서 `TcpStream.try_clone()`은 동일한 엔드포인트에 대해 독립적으로 닫을 수 있는 두 번째 핸들을 반환합니다. Windows에서는 `try_clone()`이 `Unsupported` 종류의 `IoError`를 반환합니다.
- `as_raw_fd()`는 기저 `FileDesc`를 대여합니다. 다른 서브시스템에 소유권을 넘기기 전에 복제하십시오.

## UDP (`core.net.udp`) {#udp-core-net-udp}

`UdpSocket`은 멀티캐스트 및 트래픽 클래스 제어 기능을 갖춘 비연결형(`recv_from`/`send_to`) 또는 연결형(`connect`/`recv`/`send`) 데이터그램용 아핀 소켓 핸들입니다.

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

UDP 트래픽 분류의 경우 `set_ip_tos`와 `set_ipv6_tclass`는 송신 트래픽 클래스를 요청하며, `set_ip_recvtos`와 `set_ipv6_recvtclass`는 수신 데이터그램의 보조 데이터를 요청합니다. 반환된 `Result`를 항상 검사하십시오. 소켓 공급자가 옵션을 거부할 수 있으며, 호출 성공만으로는 피어가 어떤 트래픽 클래스를 관측했는지 입증할 수 없습니다. 멀티캐스트 수신자는 `join_multicast_v4` / `leave_multicast_v4`, `set_multicast_ttl_v4`, `set_multicast_loop_v4`로 그룹 멤버십을 구성합니다. `TcpStream`과 마찬가지로 `UdpSocket.try_clone()`은 Linux와 macOS에서 핸들을 복제하고 Windows에서는 `Unsupported`를 반환합니다.

## DNS (`core.net.dns`) {#dns-core-net-dns}

`core.net.dns`는 잘린 응답에 대한 TCP 폴백 및 유계 압축 포인터 추적(`DNS_MAX_POINTER_DEPTH = 16`)을 갖춘 UDP 기반 RFC 1035 와이어 프로토콜을 구현합니다.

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
        // DnsRecordEntry는 공개 필드 `record: DnsRecord`와 `ttl: Int`를 가집니다.
        // record_type()은 소유된 Text 니모닉("A", "AAAA", "MX", ...)을 반환합니다.
        let kind = entry.record.record_type();
        print(f"MX record ({kind}, ttl={entry.ttl})");
    }
    Result.Ok(())
}
```

`DnsRecord.record_type()`은 레코드 니모닉(`A`, `AAAA`, `CNAME`, `NS`, `PTR`, `MX`, `TXT`, `SRV`, `SOA`)을 담은 소유된 `Text`를 반환하므로 레코드가 스코프를 벗어난 후에도 레이블이 유효하게 유지됩니다. 비동기 진입점은 `lookup_host_async`, `lookup_addr_async`, `resolve_async`입니다.

## HTTP 타입 및 HTTP/1.1 클라이언트 (`http`, `http1_client`) {#http-types-and-http-1-1-client-http-http1client}

`core.net.http`는 프로토콜 중립 HTTP 타입(`Method`, `StatusCode`, `Version`, `Headers`, `Request`, `Response`, `Cookie`, `SameSite`, `HttpUrl`, `ClientConfig`, `HttpPoolConfig`, `HttpClient`, `HttpHandler`)을 정의합니다. `core.net.http1_client.Http1Client`는 TCP 및 순수 Verum TLS 1.3 위에서 `HttpClient`를 구현합니다.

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

- `core.net.http.HttpClient`를 구현하는 HTTP 전송 계층은 `request.into_parts()`로 요청을 소비하여 `(Method, Text, Version, Headers, Maybe<List<Byte>>)`를 얻을 수 있습니다. `Maybe.None`과 `Maybe.Some([])`는 여전히 구분됩니다.
- `Cookie`를 복제하면 선택적 `SameSite` 정책이 보존됩니다. 정책이 없는 쿠키는 `to_set_cookie_header()`에서 속성을 생략하며, `SameSite.None`, `SameSite.Lax`, `SameSite.Strict`는 각각에 해당하는 `SameSite=` 속성을 출력합니다.

## TLS 전송 {#tls-transport}

`core.net.tls`는 외부 C TLS 라이브러리나 별도의 호스트 TLS 공급자 없이 [`core.net.tls13`](/ko/docs/stdlib/net/tls/) (RFC 8446) 위에서 순수 Verum으로 TLS 1.3 전송을 구현합니다. `SystemCerts.load()`는 `SSL_CERT_FILE`(설정되어 있고 읽기 가능한 경우)과 macOS, Linux, Windows, FreeBSD의 운영 체제 표준 PEM 번들에서 신뢰할 수 있는 루트 인증서를 로드합니다.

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

- `TlsStream.connect(tcp, server_name, &config)`는 연결된 `TcpStream`, SNI 호스트명 및 클라이언트 `TlsConfig`를 소비합니다.
- `TlsStream.accept(tcp, &config)`은 `TlsConfig.server().with_identity(cert, key)` 구성을 사용하여 서버 핸드셰이크를 수행합니다. `TlsConfig.is_server()`는 구성된 역할을 보고합니다.
- 직접 연결하거나 수락할 때의 편의를 위해 `TlsConnector`(`from_config`, `connect(host, port)`)와 `TlsAcceptor`(`new(cert, key)`, `accept(tcp)`)가 `TlsConfig`를 감쌉니다.
- 확립된 `TlsStream`은 `local_addr()`, `set_read_timeout()`, `alpn_protocol()`, `negotiated_version()`, `peer_certificate()`, `peer_cert_hash_sha256()`, `export_keying_material(...)`, 그리고 `enable_ktls(&mut self)`를 통한 Linux 커널 TLS 오프로드를 노출합니다.
- MySQL 및 PostgreSQL 어댑터는 핸드셰이크가 성공한 후에만 암호화된 I/O로 전환합니다. Weft의 `Server.serve_tls`는 TCP 연결을 수락하고 HTTP를 호출하기 전에 순수 Verum TLS 1.3 서버 핸드셰이크를 실행합니다.

## Unix 도메인 스트림 및 디스크립터 전달 (`core.net.unix`) {#unix-domain-streams-and-descriptor-passing-core-net-unix}

Linux와 macOS에서 `UnixListener`와 `UnixStream`은 커널 피어 자격 증명 조회 및 `SCM_RIGHTS` 파일 디스크립터 전송 기능을 갖춘 로컬 IPC 스트림을 제공합니다.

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

- 해당 경로를 재사용해야 하는 경우 `UnixListener`를 닫은 후 파일 시스템 소켓의 경로명을 제거하십시오.
- `UnixStream.read_async(&mut bytes).await`는 용량이 예약된 `List<Byte>`에 추가하고 추가된 바이트 수를 반환합니다. 피어가 `shutdown(ShutdownKind.Write)`를 호출한 후 버퍼링된 바이트가 소진되면 읽기는 `0`을 반환합니다.
- `stream.peer_cred()`는 커널에 질의하여 `PeerCred { pid: Int32, uid: UInt32, gid: UInt32 }`를 반환합니다. 음수 `pid`는 알 수 없는 프로세스를 나타냅니다. 신원 확인 시에는 애플리케이션이 생성한 `PeerCred` 레코드 대신 항상 `peer_cred()`에 의존하십시오.

### 파일 디스크립터 전달 (`SCM_RIGHTS`) {#passing-file-descriptors-scmrights}

`core.net.unix`의 `send_fds`와 `recv_fds`는 리틀 엔디안 64비트 Linux 및 macOS를 대상으로 하며 `core.sys.common.FileDesc`를 사용하여 `Result<Int, FdPassingError>`를 반환합니다. 비어 있지 않은 바이트 슬라이스를 전달해야 하며, 각 호출은 최대 4096바이트와 253개의 디스크립터를 처리합니다.

- `stream.send_fds(buf, fds)`는 `&[Byte]`와 `&[FileDesc]`를 대여하며 송신자가 소유권을 유지합니다. 양의 짧은 쓰기(short write)가 발생한 후에는 디스크립터를 반복하지 말고 나머지 페이로드 바이트만 전송하십시오.
- `stream.recv_fds(buf, fds)`는 `&mut [Byte]`에 기록하고 수신된 디스크립터를 `&mut List<FileDesc>`에 추가합니다. 호출자는 수신된 각 디스크립터를 소유하며 정확히 한 번 닫아야 합니다. `Result.Ok(0)`은 스트림 끝을 나타냅니다.
- Linux는 수신된 디스크립터를 설치할 때 close-on-exec을 원자적으로 설정합니다. macOS에서는 `recv_fds`가 수신 후 close-on-exec을 설정하므로, 그 사이 구간에 자식 프로세스가 디스크립터를 상속하지 않도록 `fork`/`exec`와 호출을 직렬화하십시오. 수신 오류 발생 시 복구된 디스크립터는 닫히고 `fds`의 기존 항목은 그대로 유지되지만 소켓이 페이로드 바이트를 소비했을 수는 있습니다.

| `FdPassingError` 배리언트 | 의미 |
| --- | --- |
| `Os(code)` | 시스템 콜이 플랫폼의 `errno`와 함께 실패했습니다. |
| `Malformed(message)` | 빈 바이트 슬라이스 또는 과도한 디스크립터 수를 포함한 유효하지 않은 입력 또는 제어 데이터입니다. |
| `ControlBufferTooSmall { need, have }` | 필요한 보조 버퍼 공간과 사용 가능한 보조 버퍼 공간(바이트 단위); 잘림 시 `need`는 하한일 수 있습니다. |
| `NotImplemented(message)` | 대상 플랫폼이 디스크립터 전달을 지원하지 않습니다. |

:::note{title="플랫폼 검증"}
실제 소켓 검사는 패키징된 macOS 인터프리터를 통한 디스크립터 전송을 다룹니다. `SCM_RIGHTS`에 대한 Linux 실행 및 네이티브 AOT 바이너리는 아직 검증되지 않았습니다.
:::

## WebSocket 프레이밍 (`core.net.websocket`) {#websocket-framing-core-net-websocket}

`core.net.websocket`은 특정 소켓 루프에 결합되지 않고 RFC 6455 와이어 프레이밍 및 오프닝 핸드셰이크 키 유도를 구현합니다.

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

## 상속된 리스너 및 우아한 종료 (`core.net.shutdown`) {#inherited-listeners-and-graceful-shutdown-core-net-shutdown}

`core.net.shutdown`은 `CancellationToken`을 기준으로 진행 중인 연결을 추적하기 위한 `GracefulShutdown` + 아핀 `ConnectionGuard`뿐만 아니라 Linux 및 macOS에서의 systemd 스타일 소켓 활성화를 제공합니다.

- 디스크립터를 재사용하거나 스레드를 스폰하기 전에 시작 시 `listen_fds()`를 한 번 호출하십시오. 이 함수는 현재 프로세스에 대해 `LISTEN_PID`를 확인하고 양의 10진수 `LISTEN_FDS`를 파싱하며(제공된 경우 Linux에서 `LISTEN_PIDFDID` 검증), fd 3부터 시작하는 각 전달된 디스크립터에 close-on-exec을 표시합니다.
- 어떤 디스크립터도 닫기 전에 `listen_fd(index)`(0부터 시작)를 호출하여 모든 디스크립터를 회수하십시오. 환경은 유지되므로 반복 조회 시 동일한 디스크립터를 반환합니다.
- `fd`를 배타적으로 소유하고 동시 닫기나 교체를 방지할 때만 `unsafe` 블록 내부에서 `tcp_listener_from_raw_fd(fd)` 또는 `unix_listener_from_raw_fd(fd)`를 사용하십시오. 각 함수는 소켓 패밀리, 스트림 타입 및 리스닝 상태를 검증하고 close-on-exec을 활성화합니다. `Result.Err(IoError)` 시 호출자가 `fd`의 소유권을 유지합니다. Unix 리스너 경로는 유효한 UTF-8이어야 합니다. 지원되지 않는 플랫폼은 미지원 연산 오류를 반환합니다.

## RFC 헬퍼 모듈 {#rfc-helper-modules}

`core.net`은 클라이언트, 서버, CDN 및 리버스 프록시에서 사용할 수 있는 독립적이고 할당 규율을 준수하는 RFC 파서 및 결정 엔진을 제공합니다:

| 모듈 | RFC | 주요 API |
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
    // 1. CIDR 포함 여부
    let mut allow = CidrSet.new();
    let _ = allow.add_text(&"10.0.0.0/8");
    assert(allow.contains(&IpAddr.v4(10, 42, 0, 1)));

    // 2. HTTP 범위 해석 (RFC 9110 §14)
    if let Result.Ok(rs) = parse_range_header(&"bytes=0-99, 50-199") {
        if let Result.Ok(merged) = resolve_and_merge(&rs, 1000_u64) {
            let hdr = encode_content_range(&merged[0], 1000_u64);
            assert_eq(hdr, "bytes 0-199/1000");
        }
    }

    // 3. 콘텐츠 협상
    let prefs = parse_accept(&"text/html;q=0.8, application/json;q=1.0");
    let offers: List<Text> = ["text/html", "application/json"];
    assert_eq(select_best_media(&prefs, &offers), Maybe.Some("application/json"));

    // 4. Cache-Control 지시문
    let cc = parse_cache_control(&"public, max-age=60, stale-while-revalidate=30");
    assert_eq(cc.max_age, Maybe.Some(60_u64));

    // 5. 증분 HTTP/1.1 요청 파서
    let mut parser = HttpParser.request();
    let raw = b"GET /health HTTP/1.1\r\nHost: example.com\r\n\r\n";
    if parser.feed(raw) is ParseProgress.Done { .. } {
        assert_eq(parser.path(raw), b"/health");
    }

    // 6. Link 헤더 (RFC 8288), URI 템플릿 (RFC 6570), IPv6 정규화 (RFC 5952)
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

## 함께 보기 {#see-also}

- **[`core.net.tls13`](/ko/docs/stdlib/net/tls/)** — 순수 Verum TLS 1.3 프로토콜 엔진 (RFC 8446).
- **[`core.net.quic`](/ko/docs/stdlib/net/quic/)** — 순수 Verum QUIC v1 전송 (RFC 9000 / 9001 / 9002).
- **[`core.net.http3` / `core.net.h3`](/ko/docs/stdlib/net/http3/)** — 순수 Verum HTTP/3 및 QPACK (RFC 9114 / 9204).
- **[`core.net.http2`](/ko/docs/stdlib/http2)** — 순수 Verum HTTP/2 프레이밍, HPACK 및 스트림 상태 머신.
- **[`core.net.proxy`](/ko/docs/stdlib/proxy)** — 업스트림 풀, 상태 점검, 로드 밸런서, 서킷 브레이커, 재시도 및 속도 제한기 프리미티브.
- **[`core.net.weft`](/ko/docs/stdlib/net/weft/overview)** — 타입 지정 HTTP 서버 및 리버스 프록시 프레임워크.
- **[`core.io`](/ko/docs/stdlib/io)** — `Read`/`Write`/`AsyncRead`/`AsyncWrite` 프로토콜.
- **[`core.async`](/ko/docs/stdlib/async)** — 네트워크 I/O를 구동하는 실행기 및 구조적 동시성.
- **[`core.sys`](/ko/docs/stdlib/sys)** — 네트워크 스택 하부의 V-LLSI 시스템 콜.
- **[`core.encoding`](/ko/docs/stdlib/encoding)** — JSON, CBOR, MessagePack, Base64, Base32, hex, PEM, varint, DER.
- **[`core.security` 인증 프리미티브](/ko/docs/stdlib/security/auth-primitives)** — JWT, COSE, TOTP, 비밀번호 해싱, CSPRNG 토큰, HPKE, Merkle.
