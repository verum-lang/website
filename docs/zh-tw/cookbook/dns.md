---
title: "DNS 查詢"
description: "解析主機名稱 —— A、AAAA、MX、TXT、SRV、CNAME、PTR —— 包含非同步查詢與自訂解析器。"
locale: "zh-tw"
canonicalId: "cookbook/dns"
canonicalSha256: "cbde6aa56a56f1e0"
slug: "/zh-tw/docs/cookbook/dns"
---

# DNS 查詢 {#dns-lookup}

Verum 內建一套純 Verum 實作的 DNS 用戶端（以 UDP 傳輸並支援 TCP 回退的 RFC 1035），其協定實作不需要依賴 libc 的 `getaddrinfo`。底層宿主直譯器的 socket 路徑可能會使用 libc；產生的 AOT 傳輸層則必須遵守[嚴格目標邊界](/zh-tw/docs/architecture/no-libc-architecture)。非同步自由函式會參與非同步執行期（async runtime），並遵守逾時設定與結構化並行（structured concurrency）。

## 快速入門 {#quick-start}

組態自訂的純 Verum `Resolver`，並在無需外部網路相依性的情況下離線檢查型別化的 `DnsRecord` 值：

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

## 正向解析 {#forward-resolution}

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

輸出：

```text
example.com -> 93.184.216.34
example.com -> 2606:2800:220:1:248:1893:25c8:1946
```

`lookup_host_async(host)` 會同時傳回 A 與 AAAA 記錄，打包為 `List<IpAddr>`。特定位址家族的函式則是同步的 —— 並沒有 `lookup_host_v4_async` 或 `lookup_host_v6_async`：

```verum
fn lookup_families(host: &Text) -> Result<(List<Ipv4Addr>, List<Ipv6Addr>), DnsError> {
    let v4 = lookup_host_v4(host)?;
    let v6 = lookup_host_v6(host)?;
    Result.Ok((v4, v6))
}
```

`core.net.dns` 的非同步介面包含三個自由函式 —— `lookup_host_async`、`lookup_addr_async` 與 `resolve_async`。模組中的其他所有函式（包含所有 `Resolver` 方法）皆為同步執行。

## 反向解析（PTR） {#reverse-resolution-ptr}

```verum
mount core.net.{IpAddr, Ipv4Addr, lookup_addr_async};

async fn print_ptr() {
    let addr = IpAddr.V4(Ipv4Addr.new(1, 1, 1, 1));
    match lookup_addr_async(&addr).await {
        Result.Ok(name) => print(f"{addr} -> {name}"),
        Result.Err(e)   => eprint(f"dns: {e:?}"),
    }
}
// Output: 1.1.1.1 -> one.one.one.one
```

大多數公開解析器會對 PTR 查詢施加速率限制。若你需要進行大量反向解析，請搭配退避重試機制（backoff）—— 請參閱[韌性設計](/zh-tw/docs/cookbook/resilience)。

## 為 `connect()` 解析位址 {#resolve-for-connect}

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

`TcpStream.connect_async` 針對任何 `ToSocketAddrs` 目標都是泛型的，因此在多數程式碼中你不需要直接呼叫 `resolve_async`：

```verum
mount core.net.TcpStream;

async fn connect_direct() -> Result<TcpStream, core.io.IoError> {
    // 隱式 DNS 解析 + 連線：
    TcpStream.connect_async("example.com:443").await
}
```

在底層，`ToSocketAddrs` 會解析主機名稱、依序嘗試傳回的每個位址，並傳回第一個成功連線的 socket。

### Happy-eyeballs 連線 {#happy-eyeballs-connect}

:::caution{title="尚未提供"}
Happy-eyeballs（RFC 8305 —— 讓 IPv6 領先起跑的 IPv4／IPv6 競速連線）尚未實作。`core.net` 中並不存在 `TcpStream.connect_happy_eyeballs_async` 或 `HappyEyeballsOptions`。

`TcpStream.connect` 與 `TcpStream.connect_async` 會透過 `ToSocketAddrs` 解析並依序嘗試傳回的位址：

```verum
mount core.net.TcpStream;

async fn connect_examples() -> Result<(), core.io.IoError> {
    let _sync_stream = TcpStream.connect((&"example.com", 443))?;
    let _async_stream = TcpStream.connect_async((&"example.com", 443)).await?;
    Result.Ok(())
}
```

由於這是循序走訪，遇到無法連達的位址時會先耗盡完整的連線逾時時間，才會嘗試下一個位址。若你需要並行競速連線多個位址，請使用 `select` 顯式競跑候選連線。
:::

## 自訂解析器 {#custom-resolver}

當你需要以下控制能力時，請使用 `Resolver`：

- 指定一組特定的名稱伺服器。
- 非預設的逾時時間或重試預算。
- A 與 AAAA 以外的記錄類型。

```verum
mount core.net.{Ipv4Addr, Resolver};

fn build_resolver() -> Resolver {
    Resolver.new()
        .nameserver_ip(Ipv4Addr.new(1, 1, 1, 1))   // Cloudflare
        .nameserver_ip(Ipv4Addr.new(8, 8, 8, 8))   // Google
        .timeout_ms(3_000)
        .retries(2)
        .use_tcp(false)          // 優先使用 UDP，發生截斷時回退至 TCP
        .search_domain("corp.internal")
        .ndots(1)
}
```

`Resolver` 的建構器介面提供 `new`、`system`、`nameserver`、`nameserver_ip`、`timeout_ms`、`retries`、`search_domain`、`ndots` 與 `use_tcp`。目前不包含 DNSSEC 驗證與各解析器獨立快取。

### 記錄類型 {#record-types}

`Resolver` 上的所有查詢方法皆為**同步**方法。三個非同步自由函式（`lookup_host_async`、`lookup_addr_async`、`resolve_async`）都不接受 `Resolver` 參數。請直接呼叫這些方法，或透過 `spawn_blocking` 從非同步執行器卸載執行：

```verum
mount core.net.{DnsError, IpAddr, Resolver};

fn query_records(resolver: &Resolver, addr: &IpAddr) -> Result<(), DnsError> {
    // 同時查詢 A + AAAA
    let _ips: List<IpAddr> = resolver.lookup(&"example.com")?;

    // MX —— (priority, exchange)
    let mxs: List<(Int, Text)> = resolver.lookup_mx(&"example.com")?;
    for (priority, exchange) in &mxs {
        print(f"{priority} {exchange}");
    }

    // TXT
    let _txts: List<Text> = resolver.lookup_txt(&"_dmarc.example.com")?;

    // SRV —— 完整組裝後的服務名稱；傳回 (priority, weight, port, target)
    let _srv: List<(Int, Int, Int, Text)> = resolver.lookup_srv(&"_imap._tcp.example.com")?;

    // NS
    let _ns: List<Text> = resolver.lookup_ns(&"example.com")?;

    // PTR —— 反向查詢
    let _name: Text = resolver.lookup_ptr(addr)?;
    Result.Ok(())
}
```

CNAME 與 SOA 沒有專屬的便捷方法；請透過通用的 `query` 方法向伺服器請求它們。

### 任意查詢類型 {#arbitrary-query-type}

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

`DnsRecordType` 具有十個變體：`A`、`AAAA`、`CNAME`、`MX`、`TXT`、`NS`、`PTR`、`SRV`、`SOA` 與 `ANY`。每個 `DnsRecordEntry` 都會將一個 `record: DnsRecord` 與其以秒為單位的 `ttl: Int` 配對。

## 快取 {#caching}

:::caution{title="無內建 DNS 快取"}
`core.net.dns` 不會維護內部回應快取。每次呼叫 `lookup`、`query` 或自由查詢函式時，都會直接向名稱伺服器發出查詢。

如果你的應用程式需要 DNS 快取，請將結果儲存在你自己的快取中（例如以 `(hostname, DnsRecordType)` 作為鍵，並使用每個 `DnsRecordEntry` 傳回的 `ttl` 欄位來判斷過期時間）。
:::

## DNS-over-HTTPS (DoH) {#dns-over-https-doh}

:::caution{title="尚未提供"}
`core.net.dns` 未包含 DNS-over-HTTPS (DoH) 傳輸層。`Resolver` 透過明文 UDP 進行通訊並支援 TCP 回退（或透過 `.use_tcp(true)` 直接使用 TCP）。若你需要 DoH，請自行編碼線上訊息（wire message），並透過 [`Http1Client`](/zh-tw/docs/cookbook/http-client) 向指定的 DoH 端點發出 HTTPS 請求。
:::

## 驗證輔助函式 {#validation-helpers}

`core.net.dns` 匯出了 `is_ip_address(&Text) -> Bool` 與 `is_valid_domain(&Text) -> Bool`，讓你避免對 IP 常值或格式錯誤的主機名稱發出 DNS 查詢：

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

## 具備背壓的批次解析 {#bulk-resolution-with-backpressure}

若要並行解析大量主機名稱而不致壓垮名稱伺服器，請在 `nursery` 內透過 `core.async.semaphore.AsyncSemaphore` 限制並行數，並以 `Mutex` 保護共享的輸出映射表：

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

## DNS 錯誤 {#dns-errors}

`core.net.dns.DnsError` 定義了 13 個變體：

| `DnsError` 變體 | 意義 |
|---|---|
| `NotFound` | 網域不存在（`NXDOMAIN`）。 |
| `HostNotFound` | 找不到該主機。 |
| `TryAgain` | 暫時性查詢失敗；可安全重試。 |
| `NoRecovery` | 無法復原的解析器錯誤。 |
| `NoData` | 網域名稱有效，但沒有所請求類型的記錄。 |
| `Timeout` | 在設定的逾時時間內未收到回應。 |
| `ServerError` | 名稱伺服器錯誤（`SERVFAIL`／`NOTIMP`）。 |
| `InvalidName` | 語法無效的網域名稱。 |
| `InvalidResponse` | 格式錯誤的 DNS 回應（`FORMERR` 或解碼失敗）。 |
| `NetworkError(Text)` | 底層 socket 或網路失敗。 |
| `Truncated` | UDP 回應已被截斷（`TC` 旗標）且必須改用 TCP。 |
| `Refused` | 名稱伺服器拒絕此查詢（`REFUSED`）。 |
| `Other(Text)` | 其他任何附帶說明訊息的 DNS 失敗。 |

## 測試 {#testing}

:::caution{title="無內建模擬上下文"}
`core.net.dns` 並未提供 `MockResolver`，且 `Resolver` 是一般的值型別，而非用於依賴注入的 `context`。
:::

若要進行離線測試，可將 `Resolver` 指向回環（loopback）位址上的測試用名稱伺服器：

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
        // 針對未綁定的回環連接埠，作業系統可能會傳回網路錯誤而非 `Timeout`；
        // 請妥善處理實際收到的錯誤變體。
        Result.Err(err) => print(f"lookup failed: {err}"),
    }
}
```

自由函式（`lookup_host`、`lookup_addr`、`resolve` 及其 `_async` 對應版本）會讀取系統解析器設定，無法重新導向至測試用名稱伺服器；當測試必須與公網隔離時，請使用經設定的 `Resolver`。

## 延伸閱讀 {#see-also}

- **[`stdlib/net`](/zh-tw/docs/stdlib/net)** —— 完整的解析器 API 與記錄型別。
- **[TCP 回應伺服器](/zh-tw/docs/cookbook/tcp)** —— 使用 `ToSocketAddrs` 解析位址。
- **[HTTP 用戶端](/zh-tw/docs/cookbook/http-client)** —— 在底層使用 DNS 解析。
- **[韌性設計](/zh-tw/docs/cookbook/resilience)** —— 包覆網路呼叫的重試與斷路器模式。
