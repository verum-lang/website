---
title: DNS 查询
description: 解析主机名——A、AAAA、MX、TXT、SRV、CNAME、PTR——支持异步查询与自定义解析器。
locale: "zh"
canonicalId: "cookbook/dns"
canonicalSha256: "cbde6aa56a56f1e0"
slug: "/zh/docs/cookbook/dns"
---

# DNS 查询 {#dns-lookup}

Verum 内置了一个纯 Verum 实现的 DNS 客户端（基于 UDP + TCP 回退的 RFC 1035），其协议实现不依赖 libc 的 `getaddrinfo`。宿主解释器底层的套接字路径可能会使用 libc；而生成的 AOT 传输层则必须遵守[严格的目标边界](/zh/docs/architecture/no-libc-architecture)。异步自由函数参与异步运行时调度，并遵守超时与结构化并发规则。

## 快速开始 {#quick-start}

配置一个自定义的纯 Verum `Resolver`，并在无外部网络依赖的离线环境下检查类型化的 `DnsRecord` 值：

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

输出：

```text
example.com -> 93.184.216.34
example.com -> 2606:2800:220:1:248:1893:25c8:1946
```

`lookup_host_async(host)` 会以 `List<IpAddr>` 的形式同时返回 A 与 AAAA 记录。按协议族区分的函数均为同步版本——不存在 `lookup_host_v4_async` 或 `lookup_host_v6_async`：

```verum
fn lookup_families(host: &Text) -> Result<(List<Ipv4Addr>, List<Ipv6Addr>), DnsError> {
    let v4 = lookup_host_v4(host)?;
    let v6 = lookup_host_v6(host)?;
    Result.Ok((v4, v6))
}
```

`core.net.dns` 的异步接口包含三个自由函数——`lookup_host_async`、`lookup_addr_async` 和 `resolve_async`。该模块中的其余所有函数（包括 `Resolver` 的全部方法）均为同步函数。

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
// 输出：1.1.1.1 -> one.one.one.one
```

多数公共解析器都会对 PTR 查询实施速率限制。如果需要进行批量反向解析，请结合退避策略进行重试——请参阅[弹性模式](/zh/docs/cookbook/resilience)。

## 为 `connect()` 执行解析 {#resolve-for-connect}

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

`TcpStream.connect_async` 本身对任何实现了 `ToSocketAddrs` 的目标都是泛型的，因此在大多数代码中你无需直接调用 `resolve_async`：

```verum
mount core.net.TcpStream;

async fn connect_direct() -> Result<TcpStream, core.io.IoError> {
    // 隐式 DNS 解析 + 连接：
    TcpStream.connect_async("example.com:443").await
}
```

在底层，`ToSocketAddrs` 会解析主机名，按顺序逐一尝试返回的每个地址，并返回第一个连接成功的套接字。

### Happy-eyeballs 连接 {#happy-eyeballs-connect}

:::caution{title="暂不可用"}
Happy-eyeballs（RFC 8305——给予 IPv6 领先优势并与 IPv4 竞速连接）尚未实现。`core.net` 中既不存在 `TcpStream.connect_happy_eyeballs_async`，也不存在 `HappyEyeballsOptions`。

`TcpStream.connect` 与 `TcpStream.connect_async` 通过 `ToSocketAddrs` 进行解析，并按顺序逐一尝试返回的地址列表：

```verum
mount core.net.TcpStream;

async fn connect_examples() -> Result<(), core.io.IoError> {
    let _sync_stream = TcpStream.connect((&"example.com", 443))?;
    let _async_stream = TcpStream.connect_async((&"example.com", 443)).await?;
    Result.Ok(())
}
```

由于遍历是顺序执行的，遇到不可达的地址时会耗尽完整的连接超时时间，随后才会尝试下一个地址。如果你需要并行竞速连接多个地址，请使用 `select` 显式对候选连接进行竞速。
:::

## 自定义解析器 {#custom-resolver}

在以下情况下可以使用 `Resolver`：

- 需要指定一组特定的域名服务器（nameserver）。
- 需要非默认的超时时间或重试预算。
- 需要查询 A 和 AAAA 之外的其他记录类型。

```verum
mount core.net.{Ipv4Addr, Resolver};

fn build_resolver() -> Resolver {
    Resolver.new()
        .nameserver_ip(Ipv4Addr.new(1, 1, 1, 1))   // Cloudflare
        .nameserver_ip(Ipv4Addr.new(8, 8, 8, 8))   // Google
        .timeout_ms(3_000)
        .retries(2)
        .use_tcp(false)          // 优先使用 UDP，响应截断时回退到 TCP
        .search_domain("corp.internal")
        .ndots(1)
}
```

`Resolver` 上的构建器接口包括 `new`、`system`、`nameserver`、`nameserver_ip`、`timeout_ms`、`retries`、`search_domain`、`ndots` 和 `use_tcp`。其中不包含 DNSSEC 校验，也不包含按解析器实例划分的缓存。

### 记录类型 {#record-types}

`Resolver` 上的所有查询方法均为**同步方法**。三个异步自由函数（`lookup_host_async`、`lookup_addr_async`、`resolve_async`）均不接收 `Resolver` 参数。请直接调用以下方法，或通过 `spawn_blocking` 将其从异步执行器中卸载执行：

```verum
mount core.net.{DnsError, IpAddr, Resolver};

fn query_records(resolver: &Resolver, addr: &IpAddr) -> Result<(), DnsError> {
    // 同时返回 A + AAAA
    let _ips: List<IpAddr> = resolver.lookup(&"example.com")?;

    // MX —— (priority, exchange)
    let mxs: List<(Int, Text)> = resolver.lookup_mx(&"example.com")?;
    for (priority, exchange) in &mxs {
        print(f"{priority} {exchange}");
    }

    // TXT
    let _txts: List<Text> = resolver.lookup_txt(&"_dmarc.example.com")?;

    // SRV —— 传入完整组装后的服务名；返回 (priority, weight, port, target)
    let _srv: List<(Int, Int, Int, Text)> = resolver.lookup_srv(&"_imap._tcp.example.com")?;

    // NS
    let _ns: List<Text> = resolver.lookup_ns(&"example.com")?;

    // PTR —— 反向解析
    let _name: Text = resolver.lookup_ptr(addr)?;
    Result.Ok(())
}
```

CNAME 和 SOA 没有专用的便捷方法；请通过通用的 `query` 方法请求它们。

### 任意查询类型 {#arbitrary-query-type}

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

`DnsRecordType` 包含十个变体：`A`、`AAAA`、`CNAME`、`MX`、`TXT`、`NS`、`PTR`、`SRV`、`SOA` 与 `ANY`。每个 `DnsRecordEntry` 都将一条 `record: DnsRecord` 与其以秒为单位的 `ttl: Int` 配对在一起。

## 缓存 {#caching}

:::caution{title="无内置 DNS 缓存"}
`core.net.dns` 不维护内部响应缓存。每次调用 `lookup`、`query` 或自由查询函数都会直接向域名服务器发起查询。

如果你的应用需要 DNS 缓存，请将结果保存在自己的缓存中（例如以 `(hostname, DnsRecordType)` 为键，并依据每个 `DnsRecordEntry` 返回的 `ttl` 字段控制过期）。
:::

## DNS-over-HTTPS (DoH) {#dns-over-https-doh}

:::caution{title="暂不可用"}
`core.net.dns` 不包含 DNS-over-HTTPS (DoH) 传输层。`Resolver` 通过普通 UDP 配合 TCP 回退（或经由 `.use_tcp(true)` 直接使用 TCP）进行通信。如果你需要 DoH，请自行编码报文并通过 [`Http1Client`](/zh/docs/cookbook/http-client) 向选定的 DoH 端点发起 HTTPS 请求。
:::

## 校验辅助函数 {#validation-helpers}

`core.net.dns` 导出了 `is_ip_address(&Text) -> Bool` 和 `is_valid_domain(&Text) -> Bool`，帮助你避免针对 IP 字面量或格式非法的主机名发起 DNS 查询：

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

## 带背压的批量解析 {#bulk-resolution-with-backpressure}

若要并发解析大量主机名同时避免压垮域名服务器，可在 `nursery` 中使用 `core.async.semaphore.AsyncSemaphore` 限制并发度，并用 `Mutex` 保护共享的输出映射：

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

## DNS 错误 {#dns-errors}

`core.net.dns.DnsError` 定义了 13 个变体：

| `DnsError` 变体 | 含义 |
|---|---|
| `NotFound` | 域名不存在（`NXDOMAIN`）。 |
| `HostNotFound` | 未找到主机。 |
| `TryAgain` | 临时查询失败；可以安全重试。 |
| `NoRecovery` | 不可恢复的解析器错误。 |
| `NoData` | 域名有效，但没有所请求类型的记录。 |
| `Timeout` | 在配置的超时时间内未收到响应。 |
| `ServerError` | 域名服务器错误（`SERVFAIL` / `NOTIMP`）。 |
| `InvalidName` | 语法上非法的域名。 |
| `InvalidResponse` | 格式错误的 DNS 响应（`FORMERR` 或解码失败）。 |
| `NetworkError(Text)` | 底层套接字或网络故障。 |
| `Truncated` | UDP 响应被截断（`TC` 标志），需要改用 TCP。 |
| `Refused` | 域名服务器拒绝了该查询（`REFUSED`）。 |
| `Other(Text)` | 携带描述信息的其他 DNS 故障。 |

## 测试 {#testing}

:::caution{title="无内置模拟上下文"}
`core.net.dns` 不内置 `MockResolver`，且 `Resolver` 是一个普通值，而非用于依赖注入的 `context`。
:::

如需离线测试，可将 `Resolver` 指向回环地址上的测试夹具域名服务器：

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
        // 针对未绑定的回环端口，操作系统可能会返回网络错误
        // 而非 `Timeout`；请处理实际返回的错误变体。
        Result.Err(err) => print(f"lookup failed: {err}"),
    }
}
```

自由函数（`lookup_host`、`lookup_addr`、`resolve` 及其 `_async` 对应版本）直接读取系统解析器配置，无法重定向到测试夹具域名服务器；当测试必须隔离公网时，请使用已配置的 `Resolver`。

## 另见 {#see-also}

- **[`stdlib/net`](/zh/docs/stdlib/net)** — 完整的解析器 API 与记录类型。
- **[TCP 回显服务器](/zh/docs/cookbook/tcp)** — 使用了 `ToSocketAddrs` 解析。
- **[HTTP 客户端](/zh/docs/cookbook/http-client)** — 在底层使用了 DNS 解析。
- **[弹性模式](/zh/docs/cookbook/resilience)** — 围绕网络调用构建的重试与断路器模式。
