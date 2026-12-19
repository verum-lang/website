---
title: DNS 查询
description: 解析主机名——A、AAAA、MX、TXT、SRV、CNAME、PTR——包含缓存与自定义解析器。
locale: "zh"
canonicalId: "cookbook/dns"
canonicalSha256: "e794260b973e16bd"
slug: "/zh/docs/cookbook/dns"
---

# DNS 查询 {#dns-lookup}

Verum 内置了一个纯 Verum 实现的 DNS 客户端（基于 UDP + TCP 回退的 RFC 1035），其协议实现不依赖 libc 的 `getaddrinfo`。宿主解释器底层的套接字路径可能会使用 libc；而生成的 AOT 传输层则必须遵守[严格的目标边界](/zh/docs/architecture/no-libc-architecture)。该客户端深度集成于异步运行时，全面支持取消、超时和结构化并发。

## 正向解析 {#forward-resolution}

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

输出：

```
example.com -> 93.184.216.34
example.com -> 2606:2800:220:1:248:1893:25c8:1946
```

`lookup_host_async(host)` 会以 `List<IpAddr>` 的形式返回**所有** A 与 AAAA 记录。按协议族区分的函数均为**同步**版本——目前不存在 `lookup_host_v4_async` / `lookup_host_v6_async`：

```verum
lookup_host_v4(host)      // Result<List<Ipv4Addr>, DnsError>
lookup_host_v6(host)      // Result<List<Ipv6Addr>, DnsError>
```

`core.net.dns` 的全部异步接口仅包含三个自由函数——`lookup_host_async`、`lookup_addr_async` 和 `resolve_async`。其余所有函数（包括 `Resolver` 的全部方法）均为同步函数。

## 反向解析（PTR） {#reverse-resolution-ptr}

```verum
let addr = IpAddress.V4(Ipv4Addr.new(1, 1, 1, 1));
match lookup_addr_async(&addr).await {
    Result.Ok(name) => print(f"{addr} -> {name}"),
    Result.Err(e)   => eprint(f"dns: {e:?}"),
}
// 输出：1.1.1.1 -> one.one.one.one
```

多数公共解析器都会对 PTR 查询实施速率限制。如果需要进行批量反向解析，请结合退避策略进行重试——请参阅[弹性模式](/zh/docs/cookbook/resilience)。

## 为 `connect()` 执行解析 {#resolve-for-connect}

```verum
let addrs: List<SocketAddr> =
    resolve_async("example.com", 443).await?;

let stream = TcpStream.connect_addr_async(&addrs[0]).await?;
```

`TcpStream.connect_async` 本身对任何实现了 `ToSocketAddrs` 的类型都是泛型的，因此在大多数代码中你根本无需直接调用 `resolve_async`：

```verum
// 隐式 DNS 解析 + 连接：
let stream = TcpStream.connect_async("example.com:443").await?;
```

在底层，`ToSocketAddrs` 会解析域名，按顺序尝试返回的每个地址（默认优先 IPv6），并返回第一个连接成功的套接字。

### Happy-eyeballs 连接 {#happy-eyeballs-connect}

:::caution{title="尚未发布"}
Happy-eyeballs（RFC 8305——给予 IPv6 领先优势并与 IPv4 竞速连接）**尚未实现**。`core/` 中既不存在 `TcpStream.connect_happy_eyeballs_async`，也不存在 `HappyEyeballsOptions`。

目前实际提供的实现会**按顺序**尝试解析出的地址（IPv6 在前），并返回第一个建立连接的套接字：

```verum
// 同步与异步版本均通过 `ToSocketAddrs` 进行解析，
// 并按顺序逐一尝试地址列表。
let stream = TcpStream.connect(("example.com", 443))?;
let stream = TcpStream.connect_async(("example.com", 443)).await?;
```

实际差异体现在失败场景：顺序遍历在不可达的 IPv6 地址上会耗尽完整的连接超时时间，之后才会尝试 IPv4，而这正是 happy-eyeballs 旨在消除的延迟。如果你现在就需要竞速行为，请自行在 `select` 下并发执行两个连接。
:::

## 自定义解析器 {#custom-resolver}

在以下情况下可以使用 `Resolver`：

- 需要指定一组特定的域名服务器（nameserver）。
- 需要非默认的超时时间或重试预算。
- 需要与进程内其余部分隔离的配置。
- 需要查询 A/AAAA 之外的其他记录类型。

```verum
let resolver = Resolver.new()
    .nameserver_ip(Ipv4Addr.new(1, 1, 1, 1))   // Cloudflare
    .nameserver_ip(Ipv4Addr.new(8, 8, 8, 8))   // Google
    .timeout_ms(3_000)
    .retries(2)
    .use_tcp(false)          // 优先使用 UDP，响应截断时回退到 TCP
    .search_domain("corp.internal")
    .ndots(1);
```

完整的构建器方法包括 `new`、`system`、`nameserver`、`nameserver_ip`、`timeout_ms`、`retries`、`search_domain`、`ndots` 和 `use_tcp`——仅此而已。目前既不支持 DNSSEC 校验，也不支持每个解析器实例独立的缓存。

### 记录类型 {#record-types}

**`Resolver` 的查询方法均为同步方法。** 该模块全部的异步接口仅包含三个自由函数——`lookup_host_async`、`lookup_addr_async`、`resolve_async`——且它们都不接收 `Resolver` 参数。请直接调用下方的方法，或自行将调用移出异步执行器。

```verum
// 同时返回 A + AAAA —— 没有单独的 lookup_a / lookup_aaaa
let ips = resolver.lookup("example.com")?;              // List<IpAddr>

// MX —— 优先级与邮件交换主机名配对
let mxs = resolver.lookup_mx("example.com")?;           // List<(Int, Text)>
for (priority, exchange) in &mxs { print(f"{priority} {exchange}"); }

// TXT
let txts = resolver.lookup_txt("_dmarc.example.com")?;  // List<Text>

// SRV —— 传入已组装好的单一名称；而非 (service, proto, domain)
let srv = resolver.lookup_srv("_imap._tcp.example.com")?;
// List<(Int, Int, Int, Text)> —— 优先级、权重、端口、目标主机

// NS
let ns = resolver.lookup_ns("example.com")?;            // List<Text>

// PTR —— 反向解析
let name = resolver.lookup_ptr(&addr)?;                 // Text
```

CNAME 和 SOA 没有专用方法，可通过通用的 `query` 方法查询：

### 任意查询类型 {#arbitrary-query-type}

```verum
let entries = resolver.query("example.com", DnsRecordType.A)?;
// List<DnsRecordEntry> —— 每条记录形如 { record: DnsRecord, ttl: Int }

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

`DnsRecordType` 的定义是 `A | AAAA | CNAME | MX | TXT | NS | PTR | SRV | SOA | ANY`。注意每条记录旁边都附带着 TTL——条目是一个包含记录与 TTL 的对偶结构，而非孤立的记录本身。

## 缓存 {#caching}

:::danger{title="没有内置缓存"}

`grep -ci cache core/net/dns.vr` → **0**。每次查询都会直接发送到域名服务器。

本节先前曾记录过 `cache_clear()`、`cache_invalidate(host)`、带有 `hit_rate` 的 `cache_stats()`、用于确定性测试的 `Resolver.new().cache_capacity(0)` 构建器方法，以及缓存命中耗时“~50 ns（一次哈希表查找）”的数据。这些名称全都不存在，因此那些数字也从未被测量过——为一个并不存在的机制标出性能数据，是文档与实际代码库发生严重脱节的最明显信号。

如果你需要缓存，请自行保存查询结果：`lookup` 返回 `List<IpAddr>`，而 `query` 返回 `List<DnsRecordEntry>`，其中的 `ttl` 字段正可用于驱动缓存的过期时间。

:::

## DNS-over-HTTPS (DoH) {#dns-over-https-doh}

:::caution{title="尚未发布"}
`DnsTransport` 与 `with_transport` 并不存在，且该文件完全没有 HTTPS 相关实现：

```
grep -rlE 'DnsTransport|with_transport' core/ --include='*.vr' | wc -l  # 0
grep -cEi 'doh|dns-query|https' core/net/dns.vr                         # 0
```

`Resolver` 是真实存在的（`grep -n 'type Resolver' core/net/dns.vr`）；其构建器方法为 `nameserver`、`nameserver_ip`、`timeout_ms`、`retries`、`search_domain`、`ndots` 和 `use_tcp`——即普通 UDP 并支持 TCP 回退。下方展示的是 DoH 传输层在形态上的样子。
:::

DoH 传输层如果存在，大致会是下方这样的写法。该代码目前不可调用：无论 `DnsTransport` 还是 `with_transport` 都尚未声明，而且先前其下方关于“DoH 会复用进程的 HTTPS 连接池以实现连接级认证”的说明，同样是对一段尚无代码支撑的机制所作的空洞描述。

```verum
// 仅为示意形态 — 无法通过编译。此处均未声明。
let resolver = Resolver.new()
    .with_transport(DnsTransport.Https {
        endpoint: url#"https://cloudflare-dns.com/dns-query",
        ech: true,                       // Encrypted Client Hello
    });
```

`Resolver` 当前实际提供的是普通 UDP 加上 TCP 回退：`.nameserver(&addr)`、`.nameserver_ip(ip)`、`.timeout_ms(ms)`、`.retries(n)`、`.search_domain(d)`、`.ndots(n)`、`.use_tcp(bool)`。

## 校验辅助函数 {#validation-helpers}

避免针对本身已是 IP 字面量或明显非法的名称发起 DNS 查询：

```verum
fn should_resolve(input: &Text) -> Bool {
    !is_ip_address(input) &&
    is_valid_domain(input) &&
    input.len() <= 253                     // FQDN 最大长度
}

if should_resolve(host) {
    lookup_host_async(host).await
} else if is_ip_address(host) {
    Result.Ok([parse_ip(host)?])    // 已经是 IP
} else {
    Result.Err(DnsError.InvalidName)
}
```

## 带背压的批量解析 {#bulk-resolution-with-backpressure}

需要解析数千个主机名？可以使用 `Semaphore` 与 `nursery` 来限制并发度：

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

## DNS 错误 {#dns-errors}

| `DnsError` 变体 | 含义 |
|---|---|
| `NoRecords` | 查询成功，但未返回任何记录。 |
| `NxDomain` | 域名服务器报告该域名不存在。 |
| `ServFail` | 域名服务器发生临时故障，请重试。 |
| `Refused` | 域名服务器拒绝响应（策略限制）。 |
| `Timeout` | 在配置的超时时间内未收到应答。 |
| `InvalidName` | 语法上非法的主机名。 |
| `InvalidResponse` | 服务器返回的响应格式错误。 |
| `DnssecValidationFailed` | 已启用 DNSSEC 且校验失败。 |
| `Transport(e)` | 底层 I/O 错误。 |

## 测试 {#testing}

:::caution{title="尚未发布"}
`MockResolver` 并不存在——`core/` 中共有 0 个声明——且 `Resolver` 并不是一个上下文（context），因此本节先前展示的 `provide Resolver = mock in { … }` 同样无法写出。该示例的两半内容都虚构了毫无代码支撑的机制。
:::

`Resolver` 是一个普通值，因此测试时应将其指向测试代码自己可控的域名服务器，而不是去替换类型本身：

```verum
// 指向回环地址上测试桩域名服务器的解析器。`retries` 和 `timeout_ms`
// 可防止测试在测试桩未启动时无限挂起。
let resolver = Resolver.new()
    .nameserver_ip(Ipv4Addr.new(127, 0, 0, 1))
    .timeout_ms(200)
    .retries(0)
    .use_tcp(false);

match resolver.lookup(&"example.com") {
    Result.Ok(ips)  => assert(ips.len() > 0),
    // 实测表明，当在没有进程监听的回环端口上运行查询时，返回的错误并不是 `Timeout`。
    // 请匹配你实际预期得到的错误变体，而不是臆测关闭的端口一定会触发超时。
    Result.Err(err) => print(f"lookup failed: {err}"),
}
```

自由函数（`lookup_host`、`lookup_addr`、`resolve`）直接读取系统配置，无法重定向到自定义地址；因此，不得触及真实网络的测试应当使用 `Resolver` 及其方法。

## 另见 {#see-also}

- **[`stdlib/net`](/zh/docs/stdlib/net)** — 完整的解析器 API 与记录类型。
- **[TCP 回显服务器](/zh/docs/cookbook/tcp)** — 使用了 `ToSocketAddrs` 解析。
- **[HTTP 客户端](/zh/docs/cookbook/http-client)** — 在底层使用了 DNS 解析。
- **[弹性模式](/zh/docs/cookbook/resilience)** — 围绕 DNS 调用构建的重试与断路器。
