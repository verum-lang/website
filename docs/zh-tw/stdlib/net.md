---
sidebar_position: 1
title: net
description: "TCP、UDP、Unix 網域通訊端、DNS、HTTP/1.1、HTTP/2、HTTP/3、QUIC、TLS 1.3、WebSocket 與 RFC 網路輔助工具。"
status: partial
status_detail: "傘狀重新匯出、URL、CIDR、HTTP 快取、HTTP 範圍、URI 範本，以及精選的 HTTP/2、HTTP/3、QUIC 與 TLS 1.3 葉節點模組在直譯器下為 stable；TCP、UDP、Unix、DNS、名稱解析、HTTP、HTTP/1.1 用戶端、HTTP/2、HTTP/3、QUIC、TLS 1.3（包含用戶端／伺服器交握狀態機與型別狀態工作階段）、WebSocket、反向代理、Weft（傘狀、H3/TLS 與各子模組測試套件）、關閉與內容協商具備 partial 直譯器涵蓋，尚待完整的跨層級與實際通訊端對等性。"
locale: "zh-tw"
canonicalId: "stdlib/net"
canonicalSha256: "43c17b4af6490545"
slug: "/zh-tw/docs/stdlib/net"
---

# `core.net` — 網路通訊 {#core-net-networking}

`core.net` 是 Verum 的領域網路子系統（在 `core/rings.toml` 中屬於 **Ring 5 — domain**，其中純位址值位於 **Ring 1 — platform** 的 `core.net.addr`，而 URL 值位於 **Ring 2 — data** 的 `core.net.url`）。它提供同步與非同步傳輸通訊端、純 Verum 實作的 DNS 解析器、純 Verum 實作的 TLS 1.3 / QUIC / HTTP/2 / HTTP/3 協定堆疊、HTTP/1.1 用戶端、WebSocket 成幀、支援描述子傳遞的 Unix 網域通訊端，以及 RFC 公用剖析器。

網路 API 直接以 Verum 的 V-LLSI 系統介面為目標。主機直譯器處理常式可透過主機平台執行階段進行委派；產生的 AOT 網路程式碼則必須遵守嚴格的無 libc 目標邊界（在 Linux 與 FreeBSD 上直接使用系統呼叫、在 macOS 上使用 `libSystem.B.dylib`、在 Windows 上僅使用 `kernel32.dll`/`ntdll.dll`/Winsock 系統 ABI）。兩條路徑皆實作相同的 API 語意。請參閱[主機與 AOT 相依性需求](/zh-tw/docs/architecture/no-libc-architecture)。

## 子模組目錄 {#submodule-directory}

可直接從 `core.net` 或從下方的專用子模組掛載常見型別。

| 模組 | 掛載路徑 | 角色 | 一致性 |
| --- | --- | --- | --- |
| 傘狀模組 | `core.net` / `core.net.prelude` | 重新匯出核心位址、通訊端、DNS、HTTP 與 TLS 型別 | **stable** — [core-tests/net/mod](https://github.com/verum-lang/verum/tree/main/core-tests/net/mod) |
| 位址 | `core.net.addr` | `IpAddr`、`Ipv4Addr`、`Ipv6Addr`、`SocketAddr`、`SocketAddrV4`、`SocketAddrV6`、`AddrParseError`（Ring 1） | **partial** — [core-tests/net/addr](https://github.com/verum-lang/verum/tree/main/core-tests/net/addr) |
| 名稱解析 | `core.net.resolve` | 銜接數值字面值與 DNS 主機名稱的 `ToSocketAddrs` 協定 | **partial** — [core-tests/net/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/net/resolve) |
| TCP | `core.net.tcp` | `TcpStream`、`TcpListener`、`Incoming`、`Shutdown`（同步 + 非同步） | **partial** — [core-tests/net/tcp](https://github.com/verum-lang/verum/tree/main/core-tests/net/tcp) |
| UDP | `core.net.udp` | `UdpSocket` 資料報、群播、流量類別選項（同步 + 非同步） | **partial** — [core-tests/net/udp](https://github.com/verum-lang/verum/tree/main/core-tests/net/udp) |
| Unix 通訊端 | `core.net.unix` | `UnixStream`、`UnixListener`、`PeerCred`、`ShutdownKind`、`SCM_RIGHTS` 描述子傳遞 | **partial** — [core-tests/net/unix](https://github.com/verum-lang/verum/tree/main/core-tests/net/unix) |
| DNS | `core.net.dns` | RFC 1035 線路解析器（`Resolver`、`lookup_host`、`lookup_addr`、`DnsRecord`、`DnsError`） | **partial** — [core-tests/net/dns](https://github.com/verum-lang/verum/tree/main/core-tests/net/dns) |
| URL | `core.net.url` | 通用 RFC 3986 `Url`、`UrlError`、`percent_encode`、`percent_decode`（Ring 2） | **stable** — [core-tests/net/url](https://github.com/verum-lang/verum/tree/main/core-tests/net/url) |
| HTTP 型別 | `core.net.http` | `Method`、`StatusCode`、`Version`、`Headers`、`Request`、`Response`、`Cookie`、`HttpUrl`、`HttpClient`、`HttpHandler` | **partial** — [core-tests/net/http](https://github.com/verum-lang/verum/tree/main/core-tests/net/http) |
| HTTP/1.1 用戶端 | `core.net.http1_client` | 透過 TCP 與 TLS 1.3 實作 `HttpClient` 的 `Http1Client` | **partial** — [core-tests/net/http1_client](https://github.com/verum-lang/verum/tree/main/core-tests/net/http1_client) |
| HTTP/1.1 剖析器 | `core.net.http_parser` | 零拷貝增量式 `HttpParser`、`HeaderView`、`ChunkedDecoder` | **partial** — [core-tests/net/http_parser](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_parser) |
| TLS 傳輸 | `core.net.tls` | 建構於純 Verum TLS 1.3 之上的 `TlsStream`、`TlsConfig`、`TlsConnector`、`TlsAcceptor`、`SystemCerts` | **partial** — [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| TLS 1.3 引擎 | [`core.net.tls13`](/zh-tw/docs/stdlib/net/tls/) | 純 Verum RFC 8446 記錄層、金鑰排程、`ClientSm`/`ServerSm` 交握以及型別狀態 `TlsClient`/`TlsServer` 工作階段 | **partial** — [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| WebSocket | `core.net.websocket` | RFC 6455 `WsFrame`、`WsOpcode`、`CloseCode`、`encode`/`decode`、交握金鑰衍生 | **partial** — [core-tests/net/websocket](https://github.com/verum-lang/verum/tree/main/core-tests/net/websocket) |
| HTTP/2 | [`core.net.http2`](/zh-tw/docs/stdlib/http2) | RFC 7540 / 9113 訊框、HPACK（RFC 7541）、串流 FSM、設定 | **partial** — [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| QUIC | [`core.net.quic`](/zh-tw/docs/stdlib/net/quic/) | 純 Verum QUIC v1 傳輸（RFC 9000 / 9001 / 9002） | **partial** — [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| HTTP/3 | [`core.net.http3`](/zh-tw/docs/stdlib/net/http3/) / `core.net.h3` | 基於 QUIC 的純 Verum HTTP/3（RFC 9114）與 QPACK（RFC 9204） | **partial** — [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| 反向代理 | [`core.net.proxy`](/zh-tw/docs/stdlib/proxy) | `UpstreamPool`、`LbPool`、`ActiveHealthChecker`、`CircuitBreakerLayer`、`RetryLayer`、`RateLimiter` | **partial** — [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| Weft 伺服器 | [`core.net.weft`](/zh-tw/docs/stdlib/net/weft/overview) | 具型別 HTTP 伺服器框架、中介層、路由、背壓、SPIFFE | **partial** — [core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft) |
| 關閉與 FD | `core.net.shutdown` | `GracefulShutdown`、`ConnectionGuard`、`listen_fds`、通訊端啟用輔助函式 | **partial** — [core-tests/net/shutdown](https://github.com/verum-lang/verum/tree/main/core-tests/net/shutdown) |
| CIDR 區塊 | `core.net.cidr` | `Cidr`、`CidrSet` IPv4/IPv6 前綴剖析、包含檢查與正規化 | **stable** — [core-tests/net/cidr](https://github.com/verum-lang/verum/tree/main/core-tests/net/cidr) |
| HTTP 快取 | `core.net.http_cache` | RFC 9111 `CacheControl`、`current_age`、`freshness_lifetime_sec`、`decide` | **stable** — [core-tests/net/http_cache](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_cache) |
| HTTP 範圍 | `core.net.http_range` | RFC 9110 `parse_range_header`、`resolve_and_merge`、`encode_content_range` | **stable** — [core-tests/net/http_range](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_range) |
| 內容協商 | `core.net.content_negotiation` | `parse_accept`、`parse_accept_encoding`、`select_best_media`、`select_best_coding` | **partial** — [core-tests/net/content_negotiation](https://github.com/verum-lang/verum/tree/main/core-tests/net/content_negotiation) |
| Link 標頭 | `core.net.link_header` | RFC 8288 `LinkEntry`、`parse`、`find_rel`、`format_link_header` | **partial** — [core-tests/net/link_header](https://github.com/verum-lang/verum/tree/main/core-tests/net/link_header) |
| URI 範本 | `core.net.uri_template` | RFC 6570 `UriTemplate.parse`、`expand`、`TemplateValue` | **stable** — [core-tests/net/uri_template](https://github.com/verum-lang/verum/tree/main/core-tests/net/uri_template) |
| IPv6 規範形式 | `core.net.ipv6_canonical` | RFC 5952 `format_ipv6`、`canonicalize`、`equal_addresses` | **partial** — [core-tests/net/ipv6_canonical](https://github.com/verum-lang/verum/tree/main/core-tests/net/ipv6_canonical) |

另有兩個內部模組（`public(in core.net)`）在不擴大外部 API 介面的前提下支援上述傳輸與編解碼器：`core.net.header_huffman` 實作了 HTTP/2 HPACK 與 HTTP/3 QPACK 共用的 RFC 7541 §5.2 Huffman 編碼器／解碼器，而 `core.net.readiness` 則提供各通訊端傳輸共用的非阻塞 `AsyncIoReady` 描述子就緒（readiness）Future。

## 快速入門 {#quick-start}

在零網路 I/O 的情況下剖析 IPv4 端點與 RFC 3986 URL（`core.net.addr` 與 `core.net.url` 皆位於通訊端層級之下）：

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

## 選擇合適的層級 {#choosing-the-right-layer}

| 需求 | 主要模組 | 關鍵型別與進入點 |
|---|---|---|
| 剖析 IP、CIDR 或 URL（無 I/O） | `core.net.addr`、`core.net.cidr`、`core.net.url` | `IpAddr`、`SocketAddr`、`Cidr`、`Url`、`UriTemplate` |
| 原始 TCP、UDP 或 Unix 網域通訊端 | `core.net.tcp`、`core.net.udp`、`core.net.unix` | `TcpStream`、`TcpListener`、`UdpSocket`、`UnixStream` |
| 加密 TCP 傳輸（TLS 1.3） | `core.net.tls`（引擎：[`core.net.tls13`](/zh-tw/docs/stdlib/net/tls/)） | `TlsStream`、`TlsConnector`、`TlsAcceptor`、`SystemCerts` |
| 對外 HTTP/1.1 或 HTTP/3 用戶端 | `core.net.http1_client`、[`core.net.http3`](/zh-tw/docs/stdlib/net/http3/) | `Http1Client`、`Http3Client`、`Request`、`Response` |
| 正式環境 HTTP 伺服器與中介軟體 | [`core.net.weft`](/zh-tw/docs/stdlib/net/weft/overview) | `Router`、`Handler`、`ServiceBuilder`、背壓與 SPIFFE 層 |
| 負載平衡、健康檢查與韌性 | [`core.net.proxy`](/zh-tw/docs/stdlib/proxy) | `UpstreamPool`、`LbPool`、`ActiveHealthChecker`、`CircuitBreakerLayer`、`RetryLayer` |
| 自訂線路協定驅動程式 | [`core.net.http2`](/zh-tw/docs/stdlib/http2)、[`core.net.quic`](/zh-tw/docs/stdlib/net/quic/)、`core.net.h3`、`core.net.websocket` | HPACK/QPACK 編解碼器、QUIC v1 傳輸、`WsFrame` |

## 位址與 URL（`addr`、`resolve`、`url`） {#addresses-and-urls-addr-resolve-url}

`core.net.addr` 位於 Ring 1 且不依賴 DNS，使較低層（系統通訊端封送、X.509 SAN 比對）能建構並檢視 IP 值，而無須引入網路 I/O。透過 `ToSocketAddrs` 進行的主機名稱解析則獨立位於 `core.net.resolve`。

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

    // 繫結連接埠 0 讓作業系統選擇暫時連接埠；套用至 IPv6 SocketAddr 時，
    // with_port 會保留 IPv6 的 flowinfo 與 scope_id。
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

`core.net.url.Url.parse` 針對不含授權（authority）部分的 URL 會從 `host()` 回傳 `Maybe.None`，透過 `scheme()` 公開小寫協定方案，且當 URL 省略明確連接埠時會從 `port()` 回傳 `Maybe.None`。請從 `core.net` 掛載 `Url` 以取得通用 RFC 3986 URL 型別，並掛載 `HttpUrl` 以取得 HTTP 用戶端專用的 URL 型別。

## TCP（`core.net.tcp`） {#tcp-core-net-tcp}

`TcpListener` 與 `TcpStream` 為仿射型別（affine types）：移動控制代碼會轉移擁有權，而卸除擁有者會關閉檔案描述子。

```verum
mount core.net.tcp.{TcpListener, TcpStream, Shutdown};
mount core.io.protocols.{Read, Write};
mount core.io.{IoError};

fn echo_once() -> Result<(), IoError> {
    let listener = TcpListener.bind("127.0.0.1:0")?;
    let local = listener.local_addr()?;

    // 跨所有候選端點以共用單調截止時間進行連線。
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

### TCP 連線逾時與通訊端擁有權 {#tcp-connection-timeout-and-socket-ownership}

- `TcpStream.connect_timeout(address, timeout_ms)` 接受任何 `ToSocketAddrs` 端點與以毫秒為單位的正數逾時時間。所有候選連線共用同一個單調時間預算。同步名稱解析亦會消耗該預算，且可能在截止時間過後才返回。呼叫成功會回傳支援 `Read` 與 `Write` 的阻塞式串流。
- `TcpStream.connect_async(address)` 與 `TcpListener.accept_async()` / `incoming_async()` 公開非阻塞的非同步介面；`TcpListener.incoming()` 回傳一個 `Incoming` 迭代器（同時實作 `Iterator` 與 `IntoIterator`，可直接用於 `for conn in listener.incoming()` 迴圈）；`TcpStream.read_async(&mut bytes)` 與 `write_all_bytes(&bytes)` 則搭配 `List<Byte>` 與 `&[Byte]` 使用。
- `set_read_timeout` 與 `set_write_timeout` 每次僅影響一個方向。傳入 `Maybe.None` 可清除該方向逾時。在 Windows 上，逾時時間必須能容納於無號 32 位元毫秒值中。
- 在 Linux 與 macOS 上，`TcpStream.try_clone()` 會回傳指向同一端點的第二個可獨立關閉控制代碼。在 Windows 上，`try_clone()` 會回傳種類為 `Unsupported` 的 `IoError`。
- `as_raw_fd()` 會借用底層的 `FileDesc`。在將擁有權交給另一個子系統前，請先複製該描述子。

## UDP（`core.net.udp`） {#udp-core-net-udp}

`UdpSocket` 是用於非連線式（`recv_from`/`send_to`）或連線式（`connect`/`recv`/`send`）資料報的仿射通訊端控制代碼，並提供群播與流量類別控制功能。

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

針對 UDP 流量分類，`set_ip_tos` 與 `set_ipv6_tclass` 用於請求外送流量類別，而 `set_ip_recvtos` 與 `set_ipv6_recvtclass` 則用於請求連入資料報的輔助資料。請務必檢查回傳的 `Result`：通訊端提供者可能會拒絕某個選項，且單憑呼叫成功並不能證明對端實際觀察到了何種流量類別。群播接收端可透過 `join_multicast_v4` / `leave_multicast_v4`、`set_multicast_ttl_v4` 與 `set_multicast_loop_v4` 設定群組成員資格。與 `TcpStream` 相同，`UdpSocket.try_clone()` 在 Linux 與 macOS 上會複製控制代碼，在 Windows 上則回傳 `Unsupported`。

## DNS（`core.net.dns`） {#dns-core-net-dns}

`core.net.dns` 透過 UDP 實作 RFC 1035 線路協定，並在遇到截斷回應時回退至 TCP，同時支援有界限的壓縮指標追蹤（`DNS_MAX_POINTER_DEPTH = 16`）。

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
        // DnsRecordEntry 具有公開欄位 `record: DnsRecord` 與 `ttl: Int`。
        // record_type() 回傳擁有權 Text 助記符（"A"、"AAAA"、"MX"、...）。
        let kind = entry.record.record_type();
        print(f"MX record ({kind}, ttl={entry.ttl})");
    }
    Result.Ok(())
}
```

`DnsRecord.record_type()` 會回傳包含記錄助記符（`A`、`AAAA`、`CNAME`、`NS`、`PTR`、`MX`、`TXT`、`SRV`、`SOA`）的擁有權 `Text`，因此在記錄離開作用域後該標籤依然有效。非同步進入點包括 `lookup_host_async`、`lookup_addr_async` 與 `resolve_async`。

## HTTP 型別與 HTTP/1.1 用戶端（`http`、`http1_client`） {#http-types-and-http-1-1-client-http-http1client}

`core.net.http` 定義了協定無關的 HTTP 型別（`Method`、`StatusCode`、`Version`、`Headers`、`Request`、`Response`、`Cookie`、`SameSite`、`HttpUrl`、`ClientConfig`、`HttpPoolConfig`、`HttpClient`、`HttpHandler`）。`core.net.http1_client.Http1Client` 則透過 TCP 與純 Verum TLS 1.3 實作 `HttpClient`。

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

- 實作 `core.net.http.HttpClient` 的 HTTP 傳輸層可使用 `request.into_parts()` 消耗請求，產生 `(Method, Text, Version, Headers, Maybe<List<Byte>>)`。`Maybe.None` 與 `Maybe.Some([])` 仍可明確區分。
- 複製 `Cookie` 會保留其選用的 `SameSite` 原則。不具原則的 Cookie 在 `to_set_cookie_header()` 中會省略該屬性；`SameSite.None`、`SameSite.Lax` 與 `SameSite.Strict` 則會輸出對應的 `SameSite=` 屬性。

## TLS 傳輸 {#tls-transport}

`core.net.tls` 以純 Verum 建構於 [`core.net.tls13`](/zh-tw/docs/stdlib/net/tls/)（RFC 8446）之上實作 TLS 1.3 傳輸，無須外部 C TLS 程式庫或額外的主機 TLS 提供者。`SystemCerts.load()` 會從 `SSL_CERT_FILE`（若有設定且可讀取）以及 macOS、Linux、Windows 與 FreeBSD 上作業系統的規範 PEM 憑證束載入受信任的根憑證。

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

- `TlsStream.connect(tcp, server_name, &config)` 消耗一個已連線的 `TcpStream`、SNI 主機名稱與用戶端 `TlsConfig`。
- `TlsStream.accept(tcp, &config)` 使用 `TlsConfig.server().with_identity(cert, key)` 組態執行伺服器交握。`TlsConfig.is_server()` 會回報所設定的角色。
- 為了方便直接連線或接受連線，`TlsConnector`（`from_config`、`connect(host, port)`）與 `TlsAcceptor`（`new(cert, key)`、`accept(tcp)`）包裝了 `TlsConfig`。
- 已建立的 `TlsStream` 公開了 `local_addr()`、`set_read_timeout()`、`alpn_protocol()`、`negotiated_version()`、`peer_certificate()`、`peer_cert_hash_sha256()`、`export_keying_material(...)`，以及透過 `enable_ktls(&mut self)` 啟用的 Linux 核心 TLS 卸載功能。
- MySQL 與 PostgreSQL 配接器僅在交握成功後才切換至加密 I/O。Weft 的 `Server.serve_tls` 會接受 TCP 連線，並在呼叫 HTTP 之前先執行純 Verum TLS 1.3 伺服器交握。

## Unix 網域串流與描述子傳遞（`core.net.unix`） {#unix-domain-streams-and-descriptor-passing-core-net-unix}

在 Linux 與 macOS 上，`UnixListener` 與 `UnixStream` 提供具備核心對端憑證查詢與 `SCM_RIGHTS` 檔案描述子傳輸功能的本機 IPC 串流。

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

- 若需要重複使用檔案系統通訊端的路徑名稱，請在關閉 `UnixListener` 後移除該路徑。
- `UnixStream.read_async(&mut bytes).await` 會附加至具備預留容量的 `List<Byte>`，並回傳附加的位元組數。在對端呼叫 `shutdown(ShutdownKind.Write)` 後，待緩衝位元組排空完畢，讀取便會回傳 `0`。
- `stream.peer_cred()` 會向核心查詢並回傳 `PeerCred { pid: Int32, uid: UInt32, gid: UInt32 }`。負數 `pid` 代表未知程序。進行身分檢查時請務必依賴 `peer_cred()`，而非應用程式自行建構的 `PeerCred` 記錄。

### 傳遞檔案描述子（`SCM_RIGHTS`） {#passing-file-descriptors-scmrights}

`core.net.unix` 中的 `send_fds` 與 `recv_fds` 鎖定小端序 64 位元 Linux 與 macOS，並使用 `core.sys.common.FileDesc` 回傳 `Result<Int, FdPassingError>`。請提供非空位元組切片；每次呼叫最多可處理 4096 位元組與 253 個描述子。

- `stream.send_fds(buf, fds)` 借用 `&[Byte]` 與 `&[FileDesc]`；傳送方仍保有擁有權。在出現正數短寫入（short write）後，請傳送剩餘的有效負載位元組而不要重複傳送描述子。
- `stream.recv_fds(buf, fds)` 會寫入 `&mut [Byte]` 並將收到的描述子附加至 `&mut List<FileDesc>`。呼叫端擁有每個收到的描述子，且必須確切關閉一次。`Result.Ok(0)` 代表串流結束。
- Linux 在安裝收到的描述子時會原子性地設定 close-on-exec。在 macOS 上，`recv_fds` 會在接收後才設定 close-on-exec；請將呼叫與 `fork`/`exec` 序列化，使子程序無法在該空窗期繼承描述子。發生接收錯誤時，已復原的描述子會被關閉，且 `fds` 中原有的項目會保持不變，儘管通訊端可能已經消耗了有效負載位元組。

| `FdPassingError` 變體 | 意義 |
| --- | --- |
| `Os(code)` | 系統呼叫失敗並帶有平台的 `errno`。 |
| `Malformed(message)` | 無效的輸入或控制資料，包含空的位元組切片或過多描述子。 |
| `ControlBufferTooSmall { need, have }` | 所需與可用的輔助緩衝區空間（位元組）；截斷時 `need` 可能只是下界估計。 |
| `NotImplemented(message)` | 目標平台不支援描述子傳遞。 |

:::note{title="平台驗證"}
實際通訊端檢查已透過封裝的 macOS 直譯器涵蓋描述子傳輸。Linux 執行與原生 AOT 二進位檔的 `SCM_RIGHTS` 目前仍未驗證。
:::

## WebSocket 成幀（`core.net.websocket`） {#websocket-framing-core-net-websocket}

`core.net.websocket` 實作 RFC 6455 線路成幀與開啟交握金鑰衍生，且不耦合至特定通訊端迴圈。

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

## 繼承的監聽器與優雅關閉（`core.net.shutdown`） {#inherited-listeners-and-graceful-shutdown-core-net-shutdown}

`core.net.shutdown` 提供 `GracefulShutdown` 搭配仿射型別 `ConnectionGuard`，以依據 `CancellationToken` 追蹤進行中的連線，並支援 Linux 與 macOS 上的 systemd 風格通訊端啟用（socket activation）。

- 請於啟動時在重複使用描述子或生成執行緒之前呼叫一次 `listen_fds()`。它會比對 `LISTEN_PID` 與目前程序、剖析正十進位 `LISTEN_FDS`（在 Linux 上若提供則同時驗證 `LISTEN_PIDFDID`），並將從 fd 3 開始的每個宣告描述子標記為 close-on-exec。
- 在關閉任何描述子之前，呼叫 `listen_fd(index)`（從零開始）以取得每個描述子。環境變數會保留，因此重複查詢會回傳相同的描述子。
- 僅當你獨佔擁有 `fd` 且防止並行關閉或替換時，才在 `unsafe` 區塊內使用 `tcp_listener_from_raw_fd(fd)` 或 `unix_listener_from_raw_fd(fd)`。每個函式都會驗證通訊端家族、串流型別與監聽狀態，並啟用 close-on-exec。若回傳 `Result.Err(IoError)`，呼叫端仍保有 `fd` 的擁有權。Unix 監聽器路徑必須為有效的 UTF-8。不支援的平台會回傳不支援操作錯誤。

## RFC 輔助模組 {#rfc-helper-modules}

`core.net` 提供獨立且具備嚴謹配置紀律的 RFC 剖析器與決策引擎，適用於用戶端、伺服器、CDN 與反向代理：

| 模組 | RFC | 主要 API |
| --- | --- | --- |
| `core.net.cidr` | RFC 4632 / 4291 | `parse(&text)`、`Cidr.{contains, network_address, last_address, broadcast_address, normalize}`、`CidrSet` |
| `core.net.http_cache` | RFC 9111 | `parse(&cc)`、`current_age(&AgeInputs)`、`freshness_lifetime_sec(...)`、`decide(&DecisionInputs)` |
| `core.net.http_range` | RFC 9110 §14 | `parse_range_header(&hdr)`、`resolve_and_merge(&rs, total)`、`encode_content_range`、`encode_unsatisfiable` |
| `core.net.content_negotiation` | RFC 9110 §12 | `parse_accept`、`parse_accept_encoding`、`parse_accept_language`、`select_best_media`、`select_best_coding` |
| `core.net.http_parser` | RFC 9112 | `HttpParser.{request, response, feed}`、`HeaderView`、`ChunkedDecoder` |
| `core.net.link_header` | RFC 8288 | `parse(&hdr)`、`find_rel(&entries, &"next")`、`format_link_header(&entries)` |
| `core.net.uri_template` | RFC 6570 | `UriTemplate.parse(&tpl)`、`expand(&vars)`、`TemplateValue.{Str, List_}` |
| `core.net.ipv6_canonical` | RFC 5952 | `format_ipv6(&addr)`、`parse(&text)`、`canonicalize(&text)`、`equal_addresses(&a, &b)` |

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
    // 1. CIDR 包含檢查
    let mut allow = CidrSet.new();
    let _ = allow.add_text(&"10.0.0.0/8");
    assert(allow.contains(&IpAddr.v4(10, 42, 0, 1)));

    // 2. HTTP Range 解析（RFC 9110 §14）
    if let Result.Ok(rs) = parse_range_header(&"bytes=0-99, 50-199") {
        if let Result.Ok(merged) = resolve_and_merge(&rs, 1000_u64) {
            let hdr = encode_content_range(&merged[0], 1000_u64);
            assert_eq(hdr, "bytes 0-199/1000");
        }
    }

    // 3. 內容協商
    let prefs = parse_accept(&"text/html;q=0.8, application/json;q=1.0");
    let offers: List<Text> = ["text/html", "application/json"];
    assert_eq(select_best_media(&prefs, &offers), Maybe.Some("application/json"));

    // 4. Cache-Control 指令
    let cc = parse_cache_control(&"public, max-age=60, stale-while-revalidate=30");
    assert_eq(cc.max_age, Maybe.Some(60_u64));

    // 5. 增量式 HTTP/1.1 請求剖析器
    let mut parser = HttpParser.request();
    let raw = b"GET /health HTTP/1.1\r\nHost: example.com\r\n\r\n";
    if parser.feed(raw) is ParseProgress.Done { .. } {
        assert_eq(parser.path(raw), b"/health");
    }

    // 6. Link 標頭（RFC 8288）、URI 範本（RFC 6570）、IPv6 規範形式（RFC 5952）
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

## 延伸閱讀 {#see-also}

- **[`core.net.tls13`](/zh-tw/docs/stdlib/net/tls/)** —— 純 Verum TLS 1.3 協定引擎（RFC 8446）。
- **[`core.net.quic`](/zh-tw/docs/stdlib/net/quic/)** —— 純 Verum QUIC v1 傳輸（RFC 9000 / 9001 / 9002）。
- **[`core.net.http3` / `core.net.h3`](/zh-tw/docs/stdlib/net/http3/)** —— 純 Verum HTTP/3 與 QPACK（RFC 9114 / 9204）。
- **[`core.net.http2`](/zh-tw/docs/stdlib/http2)** —— 純 Verum HTTP/2 成幀、HPACK 與串流狀態機。
- **[`core.net.proxy`](/zh-tw/docs/stdlib/proxy)** —— 上游連線池、健康檢查、負載平衡器、斷路器、重試與速率限制器原語。
- **[`core.net.weft`](/zh-tw/docs/stdlib/net/weft/overview)** —— 具型別 HTTP 伺服器與反向代理框架。
- **[`core.io`](/zh-tw/docs/stdlib/io)** —— `Read`/`Write`/`AsyncRead`/`AsyncWrite` 協定。
- **[`core.async`](/zh-tw/docs/stdlib/async)** —— 驅動網路 I/O 的執行器與結構化並行。
- **[`core.sys`](/zh-tw/docs/stdlib/sys)** —— 網路堆疊底層的 V-LLSI 系統呼叫。
- **[`core.encoding`](/zh-tw/docs/stdlib/encoding)** —— JSON、CBOR、MessagePack、Base64、Base32、十六進位、PEM、varint、DER。
- **[`core.security` 驗證原語](/zh-tw/docs/stdlib/security/auth-primitives)** —— JWT、COSE、TOTP、密碼雜湊、CSPRNG 權杖、HPKE、Merkle。
