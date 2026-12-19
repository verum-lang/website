---
title: DNS ルックアップ
description: キャッシュやカスタムリゾルバとあわせて、ホスト名の名前解決（A、AAAA、MX、TXT、SRV、CNAME、PTR）を行います。
locale: "ja"
canonicalId: "cookbook/dns"
canonicalSha256: "e794260b973e16bd"
slug: "/ja/docs/cookbook/dns"
---

# DNS ルックアップ {#dns-lookup}

Verum には、プロトコル実装に libc の `getaddrinfo` を必要としないピュア Verum の DNS クライアント（UDP 上の RFC 1035 + TCP フォールバック）が同梱されています。ホストインタプリタのソケット経路は libc を使用する場合がありますが、生成される AOT トランスポートは[厳格なターゲット境界](/ja/docs/architecture/no-libc-architecture)に従う必要があります。このクライアントは非同期ランタイムに参加し、キャンセル、タイムアウト、構造化並行性（structured concurrency）に従います。

## 正引き解決 {#forward-resolution}

```verum
mount core.net.*;

async fn print_ips(host: &Text) using [Network] {
    match lookup_host_async(host).await {
        Result.Ok(addrs) => {
            for a in &addrs { print(f"{host} -> {a}"); }
        }
        Result.Err(e) => eprint(f"dns: {e:?}"),
    }
}
```

出力：

```
example.com -> 93.184.216.34
example.com -> 2606:2800:220:1:248:1893:25c8:1946
```

`lookup_host_async(host)` は A と AAAA の**すべての**レコードを `List<IpAddr>` として返します。アドレスファミリ別の関数は**同期**のみであり、`lookup_host_v4_async` や `lookup_host_v6_async` は存在しません。

```verum
lookup_host_v4(host)      // Result<List<Ipv4Addr>, DnsError>
lookup_host_v6(host)      // Result<List<Ipv6Addr>, DnsError>
```

`core.net.dns` の非同期 API 全体は `lookup_host_async`、`lookup_addr_async`、`resolve_async` の 3 つのフリー関数のみです。それ以外（`Resolver` の全メソッドを含む）はすべて同期関数です。

## 逆引き解決（PTR） {#reverse-resolution-ptr}

```verum
let addr = IpAddress.V4(Ipv4Addr.new(1, 1, 1, 1));
match lookup_addr_async(&addr).await {
    Result.Ok(name) => print(f"{addr} -> {name}"),
    Result.Err(e)   => eprint(f"dns: {e:?}"),
}
// 出力: 1.1.1.1 -> one.one.one.one
```

PTR ルックアップはほとんどの公開リゾルバでレート制限されています。大量の逆引き解決が必要な場合はバックオフ付きでリトライしてください — [レジリエンス](/ja/docs/cookbook/resilience)を参照してください。

## `connect()` 向けの名前解決 {#resolve-for-connect}

```verum
let addrs: List<SocketAddr> =
    resolve_async("example.com", 443).await?;

let stream = TcpStream.connect_addr_async(&addrs[0]).await?;
```

`TcpStream.connect_async` は `ToSocketAddrs` を実装する任意の型に対してすでにジェネリックであるため、ほとんどのコードでは `resolve_async` を直接呼び出す必要はありません。

```verum
// 暗黙的な DNS 解決 + 接続:
let stream = TcpStream.connect_async("example.com:443").await?;
```

裏側では `ToSocketAddrs` が名前を解決し、得られた各アドレスを順番に（デフォルトでは IPv6 優先で）試行して、最初に接続に成功したソケットを返します。

### Happy-eyeballs 接続 {#happy-eyeballs-connect}

:::caution{title="未実装"}
Happy-eyeballs（RFC 8305 — IPv6 に先行時間を与えつつ IPv4 と IPv6 を競合接続する方式）は**実装されていません**。`TcpStream.connect_happy_eyeballs_async` も `HappyEyeballsOptions` も `core/` には存在しません。

現在提供されている実装では、解決されたアドレスを IPv6 優先で**順番に**試行し、最初に接続できたソケットを返します。

```verum
// 同期版および非同期版。どちらも `ToSocketAddrs` を通じて解決し、
// アドレスリストを逐次的に走査する。
let stream = TcpStream.connect(("example.com", 443))?;
let stream = TcpStream.connect_async(("example.com", 443)).await?;
```

実用上の違いは失敗ケースに現れます。逐次走査では、到達不能な IPv6 アドレスに対して接続タイムアウト時間いっぱい待ってからでないと IPv4 を試しません。Happy-eyeballs はまさにこの遅延を解消するための仕組みです。現時点で競合接続の挙動が必要な場合は、`select` を使って 2 つの接続を自前で並列実行してください。
:::

## カスタムリゾルバ {#custom-resolver}

次のいずれかが必要な場合は `Resolver` を使用します。

- 特定のネームサーバー群の指定。
- デフォルトとは異なるタイムアウトやリトライ回数。
- プロセスの他の部分とは独立したキャッシュ。
- A / AAAA 以外のレコード型。

```verum
let resolver = Resolver.new()
    .nameserver_ip(Ipv4Addr.new(1, 1, 1, 1))   // Cloudflare
    .nameserver_ip(Ipv4Addr.new(8, 8, 8, 8))   // Google
    .timeout_ms(3_000)
    .retries(2)
    .use_tcp(false)          // まず UDP を使い、切り詰め時は TCP にフォールバック
    .search_domain("corp.internal")
    .ndots(1);
```

ビルダーメソッドの全一覧は `new`、`system`、`nameserver`、`nameserver_ip`、`timeout_ms`、`retries`、`search_domain`、`ndots`、`use_tcp` で、これがすべてです。DNSSEC 検証やリゾルバごとのキャッシュはありません。

### レコード型 {#record-types}

**`Resolver` のクエリメソッドは同期（SYNCHRONOUS）です。** このモジュールの非同期 API 全体は `lookup_host_async`、`lookup_addr_async`、`resolve_async` の 3 つのフリー関数のみであり、いずれも `Resolver` を受け取りません。以下のメソッドは直接呼び出すか、呼び出し自体を自前でエグゼキュータから切り離してください。

```verum
// A + AAAA をまとめて取得 — 個別の lookup_a / lookup_aaaa はない
let ips = resolver.lookup("example.com")?;              // List<IpAddr>

// MX — 優先度と交換先ホストのペア
let mxs = resolver.lookup_mx("example.com")?;           // List<(Int, Text)>
for (priority, exchange) in &mxs { print(f"{priority} {exchange}"); }

// TXT
let txts = resolver.lookup_txt("_dmarc.example.com")?;  // List<Text>

// SRV — (service, proto, domain) ではなく、組み立て済みの 1 つの名前
let srv = resolver.lookup_srv("_imap._tcp.example.com")?;
// List<(Int, Int, Int, Text)> — 優先度、重み、ポート、ターゲット

// NS
let ns = resolver.lookup_ns("example.com")?;            // List<Text>

// PTR — 逆引き
let name = resolver.lookup_ptr(&addr)?;                 // Text
```

CNAME と SOA には専用メソッドがありません。汎用形式である `query` を通じて取得してください。

### 任意のクエリ型 {#arbitrary-query-type}

```verum
let entries = resolver.query("example.com", DnsRecordType.A)?;
// List<DnsRecordEntry> — 各要素は { record: DnsRecord, ttl: Int }

for entry in &entries {
    print(f"ttl={entry.ttl}");
    match entry.record {
        DnsRecord.A(addr)                    => print(f"A {addr}"),
        DnsRecord.AAAA(addr)                 => print(f"AAAA {addr}"),
        DnsRecord.CNAME(name)                => print(f"CNAME {name}"),
        DnsRecord.MX { priority, exchange }  => print(f"MX {priority} {exchange}"),
        DnsRecord.TXT(text)                  => print(f"TXT {text}"),
        DnsRecord.NS(host)                   => print(f"NS {host}"),
        DnsRecord.PTR(name)                  => print(f"PTR {name}"),
        DnsRecord.SRV { priority, weight, port, target }
                                             => print(f"SRV {target}:{port}"),
        DnsRecord.SOA { mname, serial, .. }  => print(f"SOA {mname} {serial}"),
    }
}
```

`DnsRecordType` は `A | AAAA | CNAME | MX | TXT | NS | PTR | SRV | SOA | ANY` です。各レコードに TTL が付随している点に注意してください（エントリはレコード単体ではなくペアです）。

## キャッシュ {#caching}

:::danger{title="キャッシュは存在しません"}

`grep -ci cache core/net/dns.vr` → **0** です。すべてのクエリはネームサーバーへ送信されます。

このセクションには以前、`cache_clear()`、`cache_invalidate(host)`、`hit_rate` を持つ `cache_stats()`、決定論的なテスト向けの `Resolver.new().cache_capacity(0)` ビルダー、そしてキャッシュヒットの「~50 ns（ハッシュマップのルックアップ）」という数値が記載されていました。しかしこれらの名前はどれも存在せず、したがって何一つ計測されてもいませんでした — 存在しない仕組みに性能数値が付いているのは、ドキュメントがライブラリ実態から乖離している最も明確な兆候です。

キャッシュが必要な場合は結果を自分で保持してください。`lookup` は `List<IpAddr>` を返し、`query` は `List<DnsRecordEntry>` を返します。その `ttl` フィールドが、キャッシュの有効期限の基準にすべき値です。

:::

## DNS-over-HTTPS (DoH) {#dns-over-https-doh}

:::caution{title="未実装"}
`DnsTransport` と `with_transport` は存在せず、このファイルには HTTPS 関連のコードが一切ありません。

```
grep -rlE 'DnsTransport|with_transport' core/ --include='*.vr' | wc -l  # 0
grep -cEi 'doh|dns-query|https' core/net/dns.vr                         # 0
```

`Resolver` 自体は実在します（`grep -n 'type Resolver' core/net/dns.vr`）。そのビルダーは `nameserver`、`nameserver_ip`、`timeout_ms`、`retries`、`search_domain`、`ndots`、`use_tcp` であり、素の UDP と TCP フォールバックを提供します。以下の形状は、DoH トランスポートを設計した場合の見た目を示したものです。
:::

DoH トランスポートは以下のような形になりますが、呼び出し可能ではありません。`DnsTransport` も `with_transport` も存在せず、以前その下に書かれていた「DoH はコネクションレベルの認証にプロセスの HTTPS プールを再利用する」という一文も、裏付けとなるコードのない仕組みについての記述でした。

```verum
// 形状のみ — コンパイルされません。ここには何も宣言されていません。
let resolver = Resolver.new()
    .with_transport(DnsTransport.Https {
        endpoint: url#"https://cloudflare-dns.com/dns-query",
        ech: true,                       // Encrypted Client Hello
    });
```

実際に `Resolver` が提供しているのは、TCP フォールバック付きの素の UDP です（`.nameserver(&addr)`、`.nameserver_ip(ip)`、`.timeout_ms(ms)`、`.retries(n)`、`.search_domain(d)`、`.ndots(n)`、`.use_tcp(bool)`）。

## バリデーションヘルパー {#validation-helpers}

すでに IP リテラルである文字列や明らかに不正なホスト名に対して DNS クエリを発行しないようにします。

```verum
fn should_resolve(input: &Text) -> Bool {
    !is_ip_address(input) &&
    is_valid_domain(input) &&
    input.len() <= 253                     // FQDN の最大長
}

if should_resolve(host) {
    lookup_host_async(host).await
} else if is_ip_address(host) {
    Result.Ok([parse_ip(host)?])    // すでに IP
} else {
    Result.Err(DnsError.InvalidName)
}
```

## バックプレッシャー付き一括解決 {#bulk-resolution-with-backpressure}

数千件のホスト名を解決する場合は、`Semaphore` と `nursery` で同時実行数を制限します。

```verum
async fn resolve_many(hosts: &List<Text>, concurrency: Int)
    -> Map<Text, List<IpAddress>>
    using [Network, IO]
{
    let sem = Semaphore.new(concurrency);
    let mut out = Map.new();

    nursery(on_error: wait_all) {
        for host in hosts {
            let sem2 = sem.clone();
            let host2 = host.clone();
            spawn async move {
                let _permit = sem2.acquire().await;
                let ips = lookup_host_async(&host2).await
                    .unwrap_or_else(|_| List.new());
                out.insert(host2, ips);
            };
        }
    }
    out
}
```

## DNS エラー {#dns-errors}

| `DnsError` バリアント      | 意味                                       |
|-------------------------|-----------------------------------------------|
| `NoRecords`             | クエリは成功したがレコードが返されなかった。 |
| `NxDomain`              | ドメインが存在しないとネームサーバーが応答した。 |
| `ServFail`              | ネームサーバーの一時的な障害。リトライ対象。 |
| `Refused`               | ネームサーバーが応答を拒否した（ポリシー）。 |
| `Timeout`               | 設定したタイムアウト時間内に応答がなかった。 |
| `InvalidName`           | 構文的に不正なホスト名。 |
| `InvalidResponse`       | サーバーからの不正な形式の応答。 |
| `DnssecValidationFailed`| DNSSEC が有効で検証に失敗した。 |
| `Transport(e)`          | 下層の I/O エラー。 |

## テスト {#testing}

:::caution{title="未実装"}
`MockResolver` は存在せず（`core/` 内に宣言ゼロ）、`Resolver` はコンテキストでもないため、以前このセクションに載っていた `provide Resolver = mock in { … }` も書くことはできませんでした。例の前半も後半も、背後にコードのない仕組みを参照していました。
:::

`Resolver` は値であるため、テストでは型を差し替えるのではなく、自前で制御できるネームサーバーにインスタンスを向けます。

```verum
// ループバック上のテスト用ネームサーバーへ向けたリゾルバ。
// テスト用サーバーが落ちているときにハングしないよう `retries` と `timeout_ms` を絞る。
let resolver = Resolver.new()
    .nameserver_ip(Ipv4Addr.new(127, 0, 0, 1))
    .timeout_ms(200)
    .retries(0)
    .use_tcp(false);

match resolver.lookup(&"example.com") {
    Result.Ok(ips)  => assert(ips.len() > 0),
    // 誰も待ち受けていないループバックに対して実行したときのエラーは `Timeout` では**ありません**
    //（実測確認済み）。閉じたポートが実際に返すエラーバリアントを想定してマッチしてください。
    Result.Err(err) => print(f"lookup failed: {err}"),
}
```

フリー関数（`lookup_host`、`lookup_addr`、`resolve`）はシステム設定を読み取って接続先を変更できないため、ネットワークに触れてはならないテストでは `Resolver` とそのメソッドを使用してください。

## 関連項目 {#see-also}

- **[`stdlib/net`](/ja/docs/stdlib/net)** — 完全なリゾルバ API とレコード型。
- **[TCP エコーサーバー](/ja/docs/cookbook/tcp)** — `ToSocketAddrs` による名前解決を使用。
- **[HTTP クライアント](/ja/docs/cookbook/http-client)** — 内部で DNS を使用。
- **[レジリエンス](/ja/docs/cookbook/resilience)** — DNS 呼び出しを囲むリトライ／サーキットブレーカー。
