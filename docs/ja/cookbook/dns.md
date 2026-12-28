---
title: DNS ルックアップ
description: 非同期ルックアップやカスタムリゾルバを使って、ホスト名（A、AAAA、MX、TXT、SRV、CNAME、PTR）を名前解決します。
locale: "ja"
canonicalId: "cookbook/dns"
canonicalSha256: "cbde6aa56a56f1e0"
slug: "/ja/docs/cookbook/dns"
---

# DNS ルックアップ {#dns-lookup}

Verum には、プロトコル実装に libc の `getaddrinfo` を必要としないピュア Verum の DNS クライアント（UDP 上の RFC 1035 + TCP フォールバック）が同梱されています。ホストインタプリタのソケット経路は libc を使用する場合がありますが、生成される AOT トランスポートは[厳格なターゲット境界](/ja/docs/architecture/no-libc-architecture)に従う必要があります。非同期のフリー関数は非同期ランタイムに参加し、タイムアウトや構造化並行性（structured concurrency）に従います。

## クイックスタート {#quick-start}

外部ネットワークに依存せず、オフラインでカスタムのピュア Verum 製 `Resolver` を構成し、型付き `DnsRecord` 値を検査します：

```verum
mount core.net.addr.{Ipv4Addr};
mount core.net.dns.{DnsRecord, Resolver};

fn main() {
    let _resolver = Resolver.new()
        .nameserver(&"1.1.1.1")
        .timeout_ms(2500)
        .retries(2);

    let rec = DnsRecord.A(Ipv4Addr.new(127, 0, 0, 1));
    assert_eq(rec.record_type(), "A");
    assert_eq(rec.value_string(), "127.0.0.1");
    print(f"dns ok: {rec.record_type()} -> {rec.value_string()}");
}
```

## 正引き解決 {#forward-resolution}

```verum
mount core.net.*;

async fn print_ips(host: &Text) {
    match lookup_host_async(host).await {
        Result.Ok(addrs) => {
            for a in &addrs { print(f"{host} -> {a}"); }
        }
        Result.Err(e) => eprint(f"dns: {e:?}"),
    }
}
```

出力：

```text
example.com -> 93.184.216.34
example.com -> 2606:2800:220:1:248:1893:25c8:1946
```

`lookup_host_async(host)` は A と AAAA の両方のレコードを `List<IpAddr>` として返します。アドレスファミリ別の関数は同期のみであり、`lookup_host_v4_async` や `lookup_host_v6_async` は存在しません：

```verum
fn lookup_families(host: &Text) -> Result<(List<Ipv4Addr>, List<Ipv6Addr>), DnsError> {
    let v4 = lookup_host_v4(host)?;
    let v6 = lookup_host_v6(host)?;
    Result.Ok((v4, v6))
}
```

`core.net.dns` の非同期 API 全体は `lookup_host_async`、`lookup_addr_async`、`resolve_async` の 3 つのフリー関数のみです。モジュール内のその他すべての関数（`Resolver` の全メソッドを含む）は同期関数です。

## 逆引き解決（PTR） {#reverse-resolution-ptr}

```verum
mount core.net.{IpAddr, Ipv4Addr, lookup_addr_async};

async fn print_ptr() {
    let addr = IpAddr.V4(Ipv4Addr.new(1, 1, 1, 1));
    match lookup_addr_async(&addr).await {
        Result.Ok(name) => print(f"{addr} -> {name}"),
        Result.Err(e)   => eprint(f"dns: {e:?}"),
    }
}
// 出力: 1.1.1.1 -> one.one.one.one
```

PTR ルックアップはほとんどの公開リゾルバでレート制限されています。大量の逆引き解決が必要な場合はバックオフ付きでリトライしてください — [レジリエンス](/ja/docs/cookbook/resilience)を参照してください。

## `connect()` 向けの名前解決 {#resolve-for-connect}

```verum
mount core.net.{SocketAddr, TcpStream, resolve_async};

async fn connect_first() -> Result<TcpStream, Text> {
    let addrs: List<SocketAddr> = resolve_async(&"example.com", 443)
        .await
        .map_err(|e| f"{e}")?;

    TcpStream.connect_async(addrs[0])
        .await
        .map_err(|e| f"{e}")
}
```

`TcpStream.connect_async` は任意の `ToSocketAddrs` ターゲットに対してジェネリックであるため、ほとんどのコードでは `resolve_async` を直接呼び出す必要はありません：

```verum
mount core.net.TcpStream;

async fn connect_direct() -> Result<TcpStream, core.io.IoError> {
    // 暗黙的な DNS 解決 + 接続：
    TcpStream.connect_async("example.com:443").await
}
```

裏側では `ToSocketAddrs` がホスト名を解決し、得られた各アドレスを順番に試行して、最初に接続に成功したソケットを返します。

### Happy-eyeballs 接続 {#happy-eyeballs-connect}

:::caution{title="利用不可"}
Happy-eyeballs（RFC 8305 — IPv6 に先行時間を与えつつ IPv4 と IPv6 を競合接続する方式）は実装されていません。`TcpStream.connect_happy_eyeballs_async` も `HappyEyeballsOptions` も `core.net` には存在しません。

`TcpStream.connect` および `TcpStream.connect_async` は `ToSocketAddrs` を通じて解決し、返されたアドレスを順番に試行します：

```verum
mount core.net.TcpStream;

async fn connect_examples() -> Result<(), core.io.IoError> {
    let _sync_stream = TcpStream.connect((&"example.com", 443))?;
    let _async_stream = TcpStream.connect_async((&"example.com", 443)).await?;
    Result.Ok(())
}
```

走査が逐次的に行われるため、到達不能なアドレスに対しては接続タイムアウト時間いっぱい経過してから次のアドレスが試行されます。並列のアドレス競合接続が必要な場合は、`select` を用いて候補の接続を明示的に競合させてください。
:::

## カスタムリゾルバ {#custom-resolver}

次のいずれかが必要な場合は `Resolver` を使用します：

- 特定のネームサーバー群の指定。
- デフォルトとは異なるタイムアウトやリトライ回数。
- A / AAAA 以外のレコード型。

```verum
mount core.net.{Ipv4Addr, Resolver};

fn build_resolver() -> Resolver {
    Resolver.new()
        .nameserver_ip(Ipv4Addr.new(1, 1, 1, 1))   // Cloudflare
        .nameserver_ip(Ipv4Addr.new(8, 8, 8, 8))   // Google
        .timeout_ms(3_000)
        .retries(2)
        .use_tcp(false)          // まず UDP を使い、切り詰め時は TCP にフォールバック
        .search_domain("corp.internal")
        .ndots(1)
}
```

`Resolver` のビルダーサーフェスは `new`、`system`、`nameserver`、`nameserver_ip`、`timeout_ms`、`retries`、`search_domain`、`ndots`、`use_tcp` です。DNSSEC 検証やリゾルバごとのキャッシュは含まれていません。

### レコード型 {#record-types}

`Resolver` のクエリメソッドはすべて**同期**です。3 つの非同期フリー関数（`lookup_host_async`、`lookup_addr_async`、`resolve_async`）はいずれも `Resolver` を受け取りません。以下のメソッドは直接呼び出すか、`spawn_blocking` で非同期エグゼキュータからオフロードしてください：

```verum
mount core.net.{DnsError, IpAddr, Resolver};

fn query_records(resolver: &Resolver, addr: &IpAddr) -> Result<(), DnsError> {
    // A + AAAA をまとめて取得
    let _ips: List<IpAddr> = resolver.lookup(&"example.com")?;

    // MX — (priority, exchange)
    let mxs: List<(Int, Text)> = resolver.lookup_mx(&"example.com")?;
    for (priority, exchange) in &mxs {
        print(f"{priority} {exchange}");
    }

    // TXT
    let _txts: List<Text> = resolver.lookup_txt(&"_dmarc.example.com")?;

    // SRV — 組み立て済みの完全なサービス名。(priority, weight, port, target) を返す
    let _srv: List<(Int, Int, Int, Text)> = resolver.lookup_srv(&"_imap._tcp.example.com")?;

    // NS
    let _ns: List<Text> = resolver.lookup_ns(&"example.com")?;

    // PTR — 逆引き
    let _name: Text = resolver.lookup_ptr(addr)?;
    Result.Ok(())
}
```

CNAME と SOA には専用の便利メソッドがありません。汎用の `query` メソッドを通じて取得してください。

### 任意のクエリ型 {#arbitrary-query-type}

```verum
mount core.net.{DnsError, DnsRecord, DnsRecordEntry, DnsRecordType, Resolver};

fn dump_records(resolver: &Resolver) -> Result<(), DnsError> {
    let entries: List<DnsRecordEntry> = resolver.query(&"example.com", DnsRecordType.A)?;

    for entry in &entries {
        print(f"ttl={entry.ttl}");
        match &entry.record {
            DnsRecord.A(addr)                    => print(f"A {addr}"),
            DnsRecord.AAAA(addr)                 => print(f"AAAA {addr}"),
            DnsRecord.CNAME(name)                => print(f"CNAME {name}"),
            DnsRecord.MX { priority, exchange }  => print(f"MX {priority} {exchange}"),
            DnsRecord.TXT(text)                  => print(f"TXT {text}"),
            DnsRecord.NS(host)                   => print(f"NS {host}"),
            DnsRecord.PTR(name)                  => print(f"PTR {name}"),
            DnsRecord.SRV { priority, weight, port, target } => {
                print(f"SRV {priority} {weight} {target}:{port}");
            }
            DnsRecord.SOA { mname, serial, .. }  => print(f"SOA {mname} {serial}"),
        }
    }
    Result.Ok(())
}
```

`DnsRecordType` には `A`、`AAAA`、`CNAME`、`MX`、`TXT`、`NS`、`PTR`、`SRV`、`SOA`、`ANY` の 10 のバリアントがあります。各 `DnsRecordEntry` は `record: DnsRecord` と秒単位の `ttl: Int` をペアで保持します。

## キャッシュ {#caching}

:::caution{title="組み込み DNS キャッシュはありません"}
`core.net.dns` は内部にレスポンスキャッシュを持ちません。`lookup`、`query`、またはフリーのルックアップ関数を呼び出すたびに、ネームサーバーへ直接クエリが送信されます。

アプリケーションで DNS キャッシュが必要な場合は、独自のキャッシュに結果を保存してください（たとえば `(hostname, DnsRecordType)` をキーとし、各 `DnsRecordEntry` で返される `ttl` フィールドを用いて有効期限を管理します）。
:::

## DNS-over-HTTPS (DoH) {#dns-over-https-doh}

:::caution{title="利用不可"}
`core.net.dns` には DNS-over-HTTPS（DoH）トランスポートは含まれていません。`Resolver` は TCP フォールバック付きの素の UDP（または `.use_tcp(true)` による直接 TCP）で通信します。DoH が必要な場合は、ワイヤメッセージをエンコードし、選択した DoH エンドポイントに対して [`Http1Client`](/ja/docs/cookbook/http-client) で HTTPS リクエストを発行してください。
:::

## バリデーションヘルパー {#validation-helpers}

`core.net.dns` は `is_ip_address(&Text) -> Bool` と `is_valid_domain(&Text) -> Bool` をエクスポートしているため、IP リテラルや不正な形式のホスト名に対して DNS クエリを発行しないようにできます：

```verum
mount core.net.{
    DnsError, IpAddr, Ipv4Addr, Ipv6Addr,
    is_ip_address, is_valid_domain, lookup_host_async,
};

fn parse_ip_literal(input: &Text) -> Maybe<IpAddr> {
    if let Result.Ok(v4) = Ipv4Addr.parse(input) {
        return Maybe.Some(IpAddr.V4(v4));
    }
    if let Result.Ok(v6) = Ipv6Addr.parse(input) {
        return Maybe.Some(IpAddr.V6(v6));
    }
    Maybe.None
}

fn should_resolve(input: &Text) -> Bool {
    !is_ip_address(input) && is_valid_domain(input) && input.len() <= 253
}

async fn resolve_or_parse(host: &Text) -> Result<List<IpAddr>, DnsError> {
    if should_resolve(host) {
        lookup_host_async(host).await
    } else if let Maybe.Some(ip) = parse_ip_literal(host) {
        Result.Ok([ip])
    } else {
        Result.Err(DnsError.InvalidName)
    }
}
```

## バックプレッシャー付き一括解決 {#bulk-resolution-with-backpressure}

ネームサーバーに過負荷をかけずに多数のホスト名を同時解決するには、`nursery` 内で `core.async.semaphore.AsyncSemaphore` を用いて同時実行数を制限し、共有出力マップを `Mutex` で保護します：

```verum
mount core.async.semaphore.AsyncSemaphore;
mount core.net.{IpAddr, lookup_host_async};
mount core.sync.Mutex;

async fn resolve_many(hosts: &List<Text>, concurrency: Int) -> Map<Text, List<IpAddr>> {
    let sem = Shared.new(AsyncSemaphore.new(concurrency));
    let out: Shared<Mutex<Map<Text, List<IpAddr>>>> = Shared.new(Mutex.new(Map.new()));

    nursery(on_error: wait_all) {
        for host in hosts {
            let sem_ref = sem.clone();
            let out_ref = out.clone();
            let host_owned = host.clone();
            spawn {
                if let Result.Ok(_permit) = sem_ref.acquire().await {
                    let ips = match lookup_host_async(&host_owned).await {
                        Result.Ok(found) => found,
                        Result.Err(_) => List.new(),
                    };
                    let mut guard = out_ref.lock().unwrap();
                    guard.insert(host_owned, ips);
                }
            };
        }
    }

    let guard = out.lock().unwrap();
    guard.clone()
}
```

## DNS エラー {#dns-errors}

`core.net.dns.DnsError` は 13 のバリアントを定義しています：

| `DnsError` バリアント | 意味 |
|---|---|
| `NotFound` | ドメインが存在しない（`NXDOMAIN`）。 |
| `HostNotFound` | ホストが見つからなかった。 |
| `TryAgain` | 一時的なルックアップ失敗；リトライ可能。 |
| `NoRecovery` | 回復不能なリゾルバエラー。 |
| `NoData` | ドメイン名は有効だが、要求された型のレコードが存在しない。 |
| `Timeout` | 設定したタイムアウト時間内に応答を受信できなかった。 |
| `ServerError` | ネームサーバーエラー（`SERVFAIL` / `NOTIMP`）。 |
| `InvalidName` | 構文的に不正なドメイン名。 |
| `InvalidResponse` | 不正な形式の DNS 応答（`FORMERR` またはデコード失敗）。 |
| `NetworkError(Text)` | 下層のソケットまたはネットワーク障害。 |
| `Truncated` | UDP 応答が切り詰められており（`TC` フラグ）、TCP が必要。 |
| `Refused` | ネームサーバーがクエリを拒否した（`REFUSED`）。 |
| `Other(Text)` | 説明メッセージ付きのその他の DNS 失敗。 |

## テスト {#testing}

:::caution{title="組み込みモックコンテキストはありません"}
`core.net.dns` には `MockResolver` は同梱されておらず、`Resolver` は依存性注入用の `context` ではなく通常の値です。
:::

オフラインテストでは、`Resolver` をループバック上のフィクスチャネームサーバーへ向けてください：

```verum
mount core.net.{Ipv4Addr, Resolver};

fn test_loopback_resolver() {
    let resolver = Resolver.new()
        .nameserver_ip(Ipv4Addr.new(127, 0, 0, 1))
        .timeout_ms(200)
        .retries(0)
        .use_tcp(false);

    match resolver.lookup(&"example.com") {
        Result.Ok(ips) => assert(ips.len() > 0),
        // バインドされていないループバックポートに対しては、OS が `Timeout` ではなく
        // ネットワークエラーを返す場合がある。実際のエラーバリアントを処理すること。
        Result.Err(err) => print(f"lookup failed: {err}"),
    }
}
```

フリー関数（`lookup_host`、`lookup_addr`、`resolve`、およびそれらの `_async` 対応関数）はシステムリゾルバ設定を読み取り、フィクスチャネームサーバーへリダイレクトできません。テストを公開ネットワークから切り離す必要がある場合は、設定済みの `Resolver` を使用してください。

## 関連項目 {#see-also}

- **[`stdlib/net`](/ja/docs/stdlib/net)** — 完全なリゾルバ API とレコード型。
- **[TCP エコーサーバー](/ja/docs/cookbook/tcp)** — `ToSocketAddrs` による名前解決を使用。
- **[HTTP クライアント](/ja/docs/cookbook/http-client)** — 内部で DNS 解決を使用。
- **[レジリエンス](/ja/docs/cookbook/resilience)** — ネットワーク呼び出しを囲むリトライおよびサーキットブレーカーパターン。
