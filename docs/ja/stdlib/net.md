---
sidebar_position: 1
title: net
description: "TCP、UDP、Unix ドメインソケット、DNS、HTTP/1.1、HTTP/2、HTTP/3、QUIC、TLS 1.3、WebSocket、および RFC ネットワーキングヘルパー。"
status: partial
status_detail: "アンブレラ再エクスポート、URL、CIDR、HTTP キャッシュ、HTTP レンジ、URI テンプレート、および一部の HTTP/2、HTTP/3、QUIC、TLS 1.3 リーフモジュールはインタプリタ下で安定（stable）しています。TCP、UDP、Unix、DNS、名前解決、HTTP、HTTP/1.1 クライアント、HTTP/2、HTTP/3、QUIC、TLS 1.3（クライアント／サーバーハンドシェイク状態機械および型状態セッションを含む）、WebSocket、リバースプロキシ、Weft（アンブレラに加えて H3/TLS およびサブモジュール別スイート）、シャットダウン、およびコンテンツネゴシエーションは、完全なクロスティアおよび実ソケットパリティの達成待ちとして部分的なインタプリタカバレッジを持ちます。"
locale: "ja"
canonicalId: "stdlib/net"
canonicalSha256: "13000d403518059b"
slug: "/ja/docs/stdlib/net"
---

# `core.net` — ネットワーキング {#core-net-networking}

`core.net` は Verum のドメインネットワーキングサブシステムです（`core/rings.toml` では **Ring 5 — domain**、純粋なアドレス値 `core.net.addr` は **Ring 1 — platform**、URL 値 `core.net.url` は **Ring 2 — data** に配置されています）。同期および非同期のトランスポートソケット、純粋 Verum 製 DNS リゾルバ、純粋 Verum 製 TLS 1.3 / QUIC / HTTP/2 / HTTP/3 プロトコルスタック、HTTP/1.1 クライアント、WebSocket フレーミング、記述子受け渡し付き Unix ドメインソケット、および RFC ユーティリティパーサーを提供します。

ネットワーク API は Verum の V-LLSI システムインターフェースを直接ターゲットとしています。ホストインタプリタのハンドラはホストプラットフォームランタイム経由で委譲できますが、生成される AOT ネットワーキングコードは厳格な libc 非依存ターゲット境界（Linux および FreeBSD では直接システムコール、macOS では `libSystem.B.dylib`、Windows では `kernel32.dll`/`ntdll.dll`/Winsock システム ABI）に従わなければなりません。どちらのパスも同じ API セマンティクスを実装します。[ホストおよび AOT 依存関係要件](/ja/docs/architecture/no-libc-architecture)を参照してください。

## サブモジュール一覧 {#submodule-directory}

共通の型は `core.net` から直接マウントするか、以下の専用サブモジュールからマウントしてください。

| モジュール | マウントパス | 役割 | 適合性 |
| --- | --- | --- | --- |
| アンブレラ | `core.net` / `core.net.prelude` | 主要なアドレス、ソケット、DNS、HTTP、および TLS 型の再エクスポート | **stable** — [core-tests/net/mod](https://github.com/verum-lang/verum/tree/main/core-tests/net/mod) |
| アドレス | `core.net.addr` | `IpAddr`, `Ipv4Addr`, `Ipv6Addr`, `SocketAddr`, `SocketAddrV4`, `SocketAddrV6`, `AddrParseError`（Ring 1） | **partial** — [core-tests/net/addr](https://github.com/verum-lang/verum/tree/main/core-tests/net/addr) |
| 名前解決 | `core.net.resolve` | 数値リテラルと DNS ホスト名を橋渡しする `ToSocketAddrs` プロトコル | **partial** — [core-tests/net/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/net/resolve) |
| TCP | `core.net.tcp` | `TcpStream`, `TcpListener`, `Incoming`, `Shutdown`（同期 + 非同期） | **partial** — [core-tests/net/tcp](https://github.com/verum-lang/verum/tree/main/core-tests/net/tcp) |
| UDP | `core.net.udp` | `UdpSocket` データグラム、マルチキャスト、トラフィッククラスオプション（同期 + 非同期） | **partial** — [core-tests/net/udp](https://github.com/verum-lang/verum/tree/main/core-tests/net/udp) |
| Unix ソケット | `core.net.unix` | `UnixStream`, `UnixListener`, `PeerCred`, `ShutdownKind`, `SCM_RIGHTS` 記述子受け渡し | **partial** — [core-tests/net/unix](https://github.com/verum-lang/verum/tree/main/core-tests/net/unix) |
| DNS | `core.net.dns` | RFC 1035 ワイヤリゾルバ（`Resolver`, `lookup_host`, `lookup_addr`, `DnsRecord`, `DnsError`） | **partial** — [core-tests/net/dns](https://github.com/verum-lang/verum/tree/main/core-tests/net/dns) |
| URL | `core.net.url` | 汎用 RFC 3986 `Url`, `UrlError`, `percent_encode`, `percent_decode`（Ring 2） | **stable** — [core-tests/net/url](https://github.com/verum-lang/verum/tree/main/core-tests/net/url) |
| HTTP 型 | `core.net.http` | `Method`, `StatusCode`, `Version`, `Headers`, `Request`, `Response`, `Cookie`, `HttpUrl`, `HttpClient`, `HttpHandler` | **partial** — [core-tests/net/http](https://github.com/verum-lang/verum/tree/main/core-tests/net/http) |
| HTTP/1.1 クライアント | `core.net.http1_client` | TCP および TLS 1.3 上で `HttpClient` を実装する `Http1Client` | **partial** — [core-tests/net/http1_client](https://github.com/verum-lang/verum/tree/main/core-tests/net/http1_client) |
| HTTP/1.1 パーサー | `core.net.http_parser` | ゼロコピー増分 `HttpParser`, `HeaderView`, `ChunkedDecoder` | **partial** — [core-tests/net/http_parser](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_parser) |
| TLS トランスポート | `core.net.tls` | 純粋 Verum TLS 1.3 上の `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` | **partial** — [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| TLS 1.3 エンジン | [`core.net.tls13`](/ja/docs/stdlib/net/tls/) | 純粋 Verum RFC 8446 レコード層、鍵スケジュール、`ClientSm`/`ServerSm` ハンドシェイク、および型状態 `TlsClient`/`TlsServer` セッション | **partial** — [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| WebSocket | `core.net.websocket` | RFC 6455 `WsFrame`, `WsOpcode`, `CloseCode`, `encode`/`decode`, ハンドシェイク鍵導出 | **partial** — [core-tests/net/websocket](https://github.com/verum-lang/verum/tree/main/core-tests/net/websocket) |
| HTTP/2 | [`core.net.http2`](/ja/docs/stdlib/http2) | RFC 7540 / 9113 フレーム、HPACK（RFC 7541）、ストリーム FSM、設定 | **partial** — [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| QUIC | [`core.net.quic`](/ja/docs/stdlib/net/quic/) | 純粋 Verum QUIC v1 トランスポート（RFC 9000 / 9001 / 9002） | **partial** — [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| HTTP/3 | [`core.net.http3`](/ja/docs/stdlib/net/http3/) / `core.net.h3` | QUIC 上の純粋 Verum HTTP/3（RFC 9114）および QPACK（RFC 9204） | **partial** — [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| リバースプロキシ | [`core.net.proxy`](/ja/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer`, `RateLimiter` | **partial** — [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| Weft サーバー | [`core.net.weft`](/ja/docs/stdlib/net/weft/overview) | 型付き HTTP サーバーフレームワーク、ミドルウェア、ルーティング、バックプレッシャー、SPIFFE | **partial** — [core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft) |
| シャットダウン & FD | `core.net.shutdown` | `GracefulShutdown`, `ConnectionGuard`, `listen_fds`, ソケットアクティベーションヘルパー | **partial** — [core-tests/net/shutdown](https://github.com/verum-lang/verum/tree/main/core-tests/net/shutdown) |
| CIDR ブロック | `core.net.cidr` | `Cidr`, `CidrSet` IPv4/IPv6 プレフィックス解析、包含判定、正規化 | **stable** — [core-tests/net/cidr](https://github.com/verum-lang/verum/tree/main/core-tests/net/cidr) |
| HTTP キャッシュ | `core.net.http_cache` | RFC 9111 `CacheControl`, `current_age`, `freshness_lifetime_sec`, `decide` | **stable** — [core-tests/net/http_cache](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_cache) |
| HTTP レンジ | `core.net.http_range` | RFC 9110 `parse_range_header`, `resolve_and_merge`, `encode_content_range` | **stable** — [core-tests/net/http_range](https://github.com/verum-lang/verum/tree/main/core-tests/net/http_range) |
| コンテンツネゴシエーション | `core.net.content_negotiation` | `parse_accept`, `parse_accept_encoding`, `select_best_media`, `select_best_coding` | **partial** — [core-tests/net/content_negotiation](https://github.com/verum-lang/verum/tree/main/core-tests/net/content_negotiation) |
| Link ヘッダ | `core.net.link_header` | RFC 8288 `LinkEntry`, `parse`, `find_rel`, `format_link_header` | **partial** — [core-tests/net/link_header](https://github.com/verum-lang/verum/tree/main/core-tests/net/link_header) |
| URI テンプレート | `core.net.uri_template` | RFC 6570 `UriTemplate.parse`, `expand`, `TemplateValue` | **stable** — [core-tests/net/uri_template](https://github.com/verum-lang/verum/tree/main/core-tests/net/uri_template) |
| IPv6 正規化 | `core.net.ipv6_canonical` | RFC 5952 `format_ipv6`, `canonicalize`, `equal_addresses` | **partial** — [core-tests/net/ipv6_canonical](https://github.com/verum-lang/verum/tree/main/core-tests/net/ipv6_canonical) |

外部 API を広げることなく上記のトランスポートとコーデックを支えるために、さらに 2 つの内部モジュール（`public(in core.net)`）が存在します。`core.net.header_huffman` は HTTP/2 HPACK と HTTP/3 QPACK の両方で使われる共通の RFC 7541 §5.2 ハフマンエンコーダ／デコーダを実装し、`core.net.readiness` はソケットトランスポート間で共有されるノンブロッキングの `AsyncIoReady` 記述子レディネス Future を提供します。

## クイックスタート {#quick-start}

ネットワーク I/O を一切行わずに IPv4 エンドポイントと RFC 3986 URL を解析します（`core.net.addr` と `core.net.url` はどちらもソケット層より下位に位置します）。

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

## 適切なレイヤーの選択 {#choosing-the-right-layer}

| 用途 | 主なモジュール | 主な型とエントリポイント |
|---|---|---|
| IP、CIDR、または URL の解析（I/O なし） | `core.net.addr`, `core.net.cidr`, `core.net.url` | `IpAddr`, `SocketAddr`, `Cidr`, `Url`, `UriTemplate` |
| 生の TCP、UDP、または Unix ドメインソケット | `core.net.tcp`, `core.net.udp`, `core.net.unix` | `TcpStream`, `TcpListener`, `UdpSocket`, `UnixStream` |
| 暗号化された TCP トランスポート（TLS 1.3） | `core.net.tls`（エンジン：[`core.net.tls13`](/ja/docs/stdlib/net/tls/)） | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` |
| アウトバウンド HTTP/1.1 または HTTP/3 クライアント | `core.net.http1_client`, [`core.net.http3`](/ja/docs/stdlib/net/http3/) | `Http1Client`, `Http3Client`, `Request`, `Response` |
| 本番 HTTP サーバーおよびミドルウェア | [`core.net.weft`](/ja/docs/stdlib/net/weft/overview) | `Router`, `Handler`, `ServiceBuilder`, バックプレッシャーおよび SPIFFE レイヤー |
| ロードバランシング、ヘルスチェック、レジリエンス | [`core.net.proxy`](/ja/docs/stdlib/proxy) | `UpstreamPool`, `LbPool`, `ActiveHealthChecker`, `CircuitBreakerLayer`, `RetryLayer` |
| カスタムワイヤプロトコルドライバ | [`core.net.http2`](/ja/docs/stdlib/http2), [`core.net.quic`](/ja/docs/stdlib/net/quic/), `core.net.h3`, `core.net.websocket` | HPACK/QPACK コーデック、QUIC v1 トランスポート、`WsFrame` |

## アドレスと URL（`addr`、`resolve`、`url`） {#addresses-and-urls-addr-resolve-url}

`core.net.addr` は DNS に依存せず Ring 1 に位置するため、下位レイヤー（システムソケットのマーシャリング、X.509 SAN マッチング）がネットワーキング I/O を引き込むことなく IP 値を構築・検査できます。`ToSocketAddrs` を介したホスト名解決は別途 `core.net.resolve` に配置されています。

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

    // OS にエフェメラルポートを選ばせるためにポート 0 をバインドする。with_port は
    // IPv6 SocketAddr に適用された場合に IPv6 flowinfo と scope_id を保持する。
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

`core.net.url.Url.parse` は authority を持たない URL に対して `host()` から `Maybe.None` を返し、`scheme()` を通じて小文字のスキームを公開し、URL が明示的なポートを省略している場合は `port()` から `Maybe.None` を返します。汎用 RFC 3986 URL 型には `core.net` から `Url` を、HTTP クライアントの URL 型には `HttpUrl` をマウントしてください。

## TCP（`core.net.tcp`） {#tcp-core-net-tcp}

`TcpListener` と `TcpStream` はアフィン型です。ハンドルをムーブすると所有権が移転し、所有者をドロップするとファイル記述子が閉じられます。

```verum
mount core.net.tcp.{TcpListener, TcpStream, Shutdown};
mount core.io.protocols.{Read, Write};
mount core.io.{IoError};

fn echo_once() -> Result<(), IoError> {
    let listener = TcpListener.bind("127.0.0.1:0")?;
    let local = listener.local_addr()?;

    // すべての候補エンドポイント間で共有される単調増加デッドライン付きで接続する。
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

### TCP 接続タイムアウトとソケット所有権 {#tcp-connection-timeout-and-socket-ownership}

- `TcpStream.connect_timeout(address, timeout_ms)` は任意の `ToSocketAddrs` エンドポイントとミリ秒単位の正のタイムアウトを受け取ります。候補接続は単一の単調増加バジェットを共有します。同期的な名前解決もこのバジェットを消費するため、デッドライン後に返ることがあります。呼び出しが成功すると、`Read` および `Write` をサポートするブロッキングストリームが返されます。
- `TcpStream.connect_async(address)` および `TcpListener.accept_async()` / `incoming_async()` はノンブロッキング非同期サーフェスを公開します。`TcpListener.incoming()` は `Incoming` イテレータを返します（`for conn in listener.incoming()` ループで直接使えるよう `Iterator` と `IntoIterator` の両方を実装しています）。`TcpStream.read_async(&mut bytes)` と `write_all_bytes(&bytes)` は `List<Byte>` および `&[Byte]` で動作します。
- `set_read_timeout` と `set_write_timeout` は一度に片方向のみに作用します。そのタイムアウトを解除するには `Maybe.None` を渡してください。Windows ではタイムアウトが符号なし 32 ビットミリ秒値に収まる必要があります。
- Linux および macOS では、`TcpStream.try_clone()` は同じエンドポイントに対する独立してクローズ可能な 2 つ目のハンドルを返します。Windows では、`try_clone()` は種別 `Unsupported` の `IoError` を返します。
- `as_raw_fd()` は背後の `FileDesc` を借用します。別のサブシステムに所有権を渡す前に複製してください。

## UDP（`core.net.udp`） {#udp-core-net-udp}

`UdpSocket` は、コネクションレス（`recv_from`/`send_to`）または接続済み（`connect`/`recv`/`send`）データグラム用のアフィンソケットハンドルであり、マルチキャストおよびトラフィッククラス制御を備えています。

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

UDP トラフィック分類のために、`set_ip_tos` と `set_ipv6_tclass` は送信トラフィッククラスを要求し、`set_ip_recvtos` と `set_ipv6_recvtclass` は受信データグラムの補助データを要求します。返された `Result` を必ず検査してください。ソケットプロバイダがオプションを拒否する場合があり、呼び出しの成功だけではピアがどのトラフィッククラスを観測したかを証明できません。マルチキャスト受信側は `join_multicast_v4` / `leave_multicast_v4`、`set_multicast_ttl_v4`、および `set_multicast_loop_v4` でグループメンバシップを設定します。`TcpStream` と同様に、`UdpSocket.try_clone()` は Linux と macOS でハンドルを複製し、Windows では `Unsupported` を返します。

## DNS（`core.net.dns`） {#dns-core-net-dns}

`core.net.dns` は UDP 上で RFC 1035 ワイヤプロトコルを実装しており、切り詰められたレスポンスに対する TCP フォールバックと有界の圧縮ポインタ追跡（`DNS_MAX_POINTER_DEPTH = 16`）を備えています。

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
        // DnsRecordEntry は公開の `record: DnsRecord` と `ttl: Int` を持つ。
        // record_type() は所有された Text ニーモニック（"A", "AAAA", "MX", ...）を返す。
        let kind = entry.record.record_type();
        print(f"MX record ({kind}, ttl={entry.ttl})");
    }
    Result.Ok(())
}
```

`DnsRecord.record_type()` はレコードのニーモニック（`A`、`AAAA`、`CNAME`、`NS`、`PTR`、`MX`、`TXT`、`SRV`、`SOA`）を含む所有された `Text` を返すため、レコードがスコープを抜けた後もラベルは有効なまま残ります。非同期エントリーポイントは `lookup_host_async`、`lookup_addr_async`、および `resolve_async` です。

## HTTP 型および HTTP/1.1 クライアント（`http`、`http1_client`） {#http-types-and-http-1-1-client-http-http1client}

`core.net.http` はプロトコル中立の HTTP 型（`Method`、`StatusCode`、`Version`、`Headers`、`Request`、`Response`、`Cookie`、`SameSite`、`HttpUrl`、`ClientConfig`、`HttpPoolConfig`、`HttpClient`、`HttpHandler`）を定義します。`core.net.http1_client.Http1Client` は TCP および純粋 Verum TLS 1.3 上で `HttpClient` を実装します。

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

- `core.net.http.HttpClient` を実装する HTTP トランスポートは `request.into_parts()` でリクエストを消費でき、`(Method, Text, Version, Headers, Maybe<List<Byte>>)` を生成します。`Maybe.None` と `Maybe.Some([])` は引き続き区別可能です。
- `Cookie` をクローンすると、そのオプションの `SameSite` ポリシーが保持されます。ポリシーを持たないクッキーは `to_set_cookie_header()` から属性を省略し、`SameSite.None`、`SameSite.Lax`、および `SameSite.Strict` は対応する `SameSite=` 属性を出力します。

## TLS トランスポート {#tls-transport}

`core.net.tls` は外部の C TLS ライブラリや別個のホスト TLS プロバイダを必要とせず、[`core.net.tls13`](/ja/docs/stdlib/net/tls/)（RFC 8446）の上に純粋 Verum で TLS 1.3 トランスポートを実装しています。`SystemCerts.load()` は（設定されていて読み取り可能な場合は）`SSL_CERT_FILE` および macOS、Linux、Windows、FreeBSD 上の OS 正規 PEM バンドルから信頼済みルート証明書を読み込みます。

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

- `TlsStream.connect(tcp, server_name, &config)` は接続済みの `TcpStream`、SNI ホスト名、およびクライアント `TlsConfig` を消費します。
- `TlsStream.accept(tcp, &config)` は `TlsConfig.server().with_identity(cert, key)` 設定を使用してサーバーハンドシェイクを実行します。`TlsConfig.is_server()` は設定されたロールを報告します。
- 直接接続または受け入れを行う際の利便性のため、`TlsConnector`（`from_config`、`connect(host, port)`）と `TlsAcceptor`（`new(cert, key)`、`accept(tcp)`）が `TlsConfig` をラップしています。
- 確立された `TlsStream` は `local_addr()`、`set_read_timeout()`、`alpn_protocol()`、`negotiated_version()`、`peer_certificate()`、`peer_cert_hash_sha256()`、`export_keying_material(...)`、および `enable_ktls(&mut self)` 経由の Linux カーネル TLS オフロードを公開します。
- MySQL および PostgreSQL アダプタは、ハンドシェイクが成功した後にのみ暗号化 I/O に切り替わります。Weft の `Server.serve_tls` は TCP 接続を受け入れ、HTTP を呼び出す前に純粋 Verum TLS 1.3 サーバーハンドシェイクを実行します。

## Unix ドメインストリームと記述子受け渡し（`core.net.unix`） {#unix-domain-streams-and-descriptor-passing-core-net-unix}

Linux および macOS では、`UnixListener` と `UnixStream` がカーネルのピアクレデンシャルクエリと `SCM_RIGHTS` ファイル記述子転送を備えたローカル IPC ストリームを提供します。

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

- パスを再利用する必要がある場合は、`UnixListener` を閉じた後にファイルシステムソケットのパス名を削除してください。
- `UnixStream.read_async(&mut bytes).await` は予約済み容量を持つ `List<Byte>` に追記し、追記されたバイト数を返します。ピアが `shutdown(ShutdownKind.Write)` を呼び出した後、バッファ内のバイトが読み尽くされると読み取りは `0` を返します。
- `stream.peer_cred()` はカーネルに問い合わせて `PeerCred { pid: Int32, uid: UInt32, gid: UInt32 }` を返します。負の `pid` は不明なプロセスを示します。アイデンティティ検査には、アプリケーションが構築した `PeerCred` レコードではなく必ず `peer_cred()` に依存してください。

### ファイル記述子の受け渡し（`SCM_RIGHTS`） {#passing-file-descriptors-scmrights}

`core.net.unix` の `send_fds` と `recv_fds` はリトルエンディアン 64 ビット Linux および macOS をターゲットとしており、`core.sys.common.FileDesc` を使用して `Result<Int, FdPassingError>` を返します。空でないバイトスライスを渡してください。各呼び出しは最大 4096 バイトと 253 個の記述子を処理します。

- `stream.send_fds(buf, fds)` は `&[Byte]` と `&[FileDesc]` を借用し、送信側が所有権を保持します。正のショートライトの後は、記述子を繰り返さずに残りのペイロードバイトを送信してください。
- `stream.recv_fds(buf, fds)` は `&mut [Byte]` に書き込み、受信した記述子を `&mut List<FileDesc>` に追加します。呼び出し側は受信した各記述子を所有し、ちょうど 1 回クローズしなければなりません。`Result.Ok(0)` はストリーム終端を示します。
- Linux は受信した記述子をインストールする際に原子的に close-on-exec を設定します。macOS では `recv_fds` が受信後に close-on-exec を設定するため、その間のウィンドウで子プロセスが記述子を継承しないよう `fork`/`exec` と直列化してください。受信エラー時には、回収された記述子は閉じられ、`fds` 内の既存エントリは変更されませんが、ソケットがペイロードバイトを消費している可能性はあります。

| `FdPassingError` バリアント | 意味 |
| --- | --- |
| `Os(code)` | システムコールがプラットフォームの `errno` で失敗した。 |
| `Malformed(message)` | 空のバイトスライスや記述子過多を含む、無効な入力または制御データ。 |
| `ControlBufferTooSmall { need, have }` | 必要な補助バッファ空間と利用可能な空間（バイト単位）。切り詰め時は `need` が下限になる場合がある。 |
| `NotImplemented(message)` | ターゲットプラットフォームが記述子受け渡しをサポートしていない。 |

:::note{title="プラットフォーム検証"}
パッケージ化された macOS インタプリタを通じた記述子転送は実ソケットチェックでカバーされています。`SCM_RIGHTS` の Linux 実行およびネイティブ AOT バイナリは未検証のままです。
:::

## WebSocket フレーミング（`core.net.websocket`） {#websocket-framing-core-net-websocket}

`core.net.websocket` は特定のソケットループに結合することなく、RFC 6455 ワイヤフレーミングと開始ハンドシェイク鍵導出を実装しています。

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

## 継承リスナーとグレースフルシャットダウン（`core.net.shutdown`） {#inherited-listeners-and-graceful-shutdown-core-net-shutdown}

`core.net.shutdown` は、`CancellationToken` に対して実行中コネクションを追跡するための `GracefulShutdown` + アフィン型 `ConnectionGuard`、および Linux と macOS 上での systemd スタイルのソケットアクティベーションを提供します。

- 記述子を再利用したりスレッドをスポーンしたりする前に、起動時に一度だけ `listen_fds()` を呼び出してください。これは現在のプロセスに対して `LISTEN_PID` を確認し、正の 10 進数 `LISTEN_FDS` をパースし（Linux で指定されている場合は `LISTEN_PIDFDID` も検証し）、fd 3 から始まる通知された各記述子に close-on-exec を設定します。
- どの記述子も閉じる前に `listen_fd(index)`（0 始まり）を呼び出してすべての記述子を取得してください。環境変数は保持されるため、繰り返しの参照は同じ記述子を返します。
- `fd` を排他的に所有し、並行するクローズや置き換えを防止できる場合に限り、`unsafe` ブロック内で `tcp_listener_from_raw_fd(fd)` または `unix_listener_from_raw_fd(fd)` を使用してください。各関数はソケットファミリ、ストリーム種別、リスニング状態を検証し、close-on-exec を有効にします。`Result.Err(IoError)` の場合、呼び出し側が `fd` の所有権を保持します。Unix リスナーパスは有効な UTF-8 でなければなりません。未サポートプラットフォームではサポート外操作エラーを返します。

## RFC ヘルパーモジュール {#rfc-helper-modules}

`core.net` はクライアント、サーバー、CDN、およびリバースプロキシで利用可能な、スタンドアロンで割り当て規律のある RFC パーサーおよび判定エンジンを提供します。

| モジュール | RFC | 主な API |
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
    // 1. CIDR 包含判定
    let mut allow = CidrSet.new();
    let _ = allow.add_text(&"10.0.0.0/8");
    assert(allow.contains(&IpAddr.v4(10, 42, 0, 1)));

    // 2. HTTP Range 解決 (RFC 9110 §14)
    if let Result.Ok(rs) = parse_range_header(&"bytes=0-99, 50-199") {
        if let Result.Ok(merged) = resolve_and_merge(&rs, 1000_u64) {
            let hdr = encode_content_range(&merged[0], 1000_u64);
            assert_eq(hdr, "bytes 0-199/1000");
        }
    }

    // 3. コンテンツネゴシエーション
    let prefs = parse_accept(&"text/html;q=0.8, application/json;q=1.0");
    let offers: List<Text> = ["text/html", "application/json"];
    assert_eq(select_best_media(&prefs, &offers), Maybe.Some("application/json"));

    // 4. Cache-Control ディレクティブ
    let cc = parse_cache_control(&"public, max-age=60, stale-while-revalidate=30");
    assert_eq(cc.max_age, Maybe.Some(60_u64));

    // 5. 増分 HTTP/1.1 リクエストパーサー
    let mut parser = HttpParser.request();
    let raw = b"GET /health HTTP/1.1\r\nHost: example.com\r\n\r\n";
    if parser.feed(raw) is ParseProgress.Done { .. } {
        assert_eq(parser.path(raw), b"/health");
    }

    // 6. Link ヘッダ (RFC 8288)、URI テンプレート (RFC 6570)、IPv6 正規化 (RFC 5952)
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

## 関連項目 {#see-also}

- **[`core.net.tls13`](/ja/docs/stdlib/net/tls/)** — 純粋 Verum TLS 1.3 プロトコルエンジン（RFC 8446）。
- **[`core.net.quic`](/ja/docs/stdlib/net/quic/)** — 純粋 Verum QUIC v1 トランスポート（RFC 9000 / 9001 / 9002）。
- **[`core.net.http3` / `core.net.h3`](/ja/docs/stdlib/net/http3/)** — 純粋 Verum HTTP/3 および QPACK（RFC 9114 / 9204）。
- **[`core.net.http2`](/ja/docs/stdlib/http2)** — 純粋 Verum HTTP/2 フレーミング、HPACK、およびストリーム状態機械。
- **[`core.net.proxy`](/ja/docs/stdlib/proxy)** — アップストリームプール、ヘルスチェック、ロードバランサ、サーキットブレーカ、リトライ、およびレートリミッタのプリミティブ。
- **[`core.net.weft`](/ja/docs/stdlib/net/weft/overview)** — 型付き HTTP サーバーおよびリバースプロキシフレームワーク。
- **[`core.io`](/ja/docs/stdlib/io)** — `Read`/`Write`/`AsyncRead`/`AsyncWrite` プロトコル。
- **[`core.async`](/ja/docs/stdlib/async)** — ネットワーク I/O を駆動するエグゼキュータと構造化並行性。
- **[`core.sys`](/ja/docs/stdlib/sys)** — ネットワークスタックの下層にある V-LLSI システムコール。
- **[`core.encoding`](/ja/docs/stdlib/encoding)** — JSON、CBOR、MessagePack、Base64、Base32、hex、PEM、varint、DER。
- **[`core.security` 認証プリミティブ](/ja/docs/stdlib/security/auth-primitives)** — JWT、COSE、TOTP、パスワードハッシュ化、CSPRNG トークン、HPKE、Merkle。
