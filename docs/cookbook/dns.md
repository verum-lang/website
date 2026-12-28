---
title: DNS lookup
description: Resolve hostnames — A, AAAA, MX, TXT, SRV, CNAME, PTR — with async lookups and custom resolvers.
---

# DNS lookup

Verum ships a pure-Verum DNS client (RFC 1035 over UDP with TCP fallback)
whose protocol implementation does not require libc `getaddrinfo`.
The underlying host interpreter socket path may use libc; generated AOT
transport must obey the [strict target boundary](/docs/architecture/no-libc-architecture).
The async free functions participate in the async runtime and respect
timeouts and structured concurrency.

## Quick Start {#quick-start}

Configure a custom pure-Verum `Resolver` and inspect a typed `DnsRecord` value
offline without external network dependencies:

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

## Forward resolution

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

Output:

```text
example.com -> 93.184.216.34
example.com -> 2606:2800:220:1:248:1893:25c8:1946
```

`lookup_host_async(host)` returns both A and AAAA records as a
`List<IpAddr>`. The family-specific functions are synchronous — there is
no `lookup_host_v4_async` or `lookup_host_v6_async`:

```verum
fn lookup_families(host: &Text) -> Result<(List<Ipv4Addr>, List<Ipv6Addr>), DnsError> {
    let v4 = lookup_host_v4(host)?;
    let v6 = lookup_host_v6(host)?;
    Result.Ok((v4, v6))
}
```

The async surface of `core.net.dns` consists of three free functions —
`lookup_host_async`, `lookup_addr_async`, and `resolve_async`. Every
other function in the module, including every `Resolver` method, is
synchronous.

## Reverse resolution (PTR)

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

PTR lookups are rate-limited by most public resolvers. Retry with
backoff if you need bulk reverse resolution — see
[Resilience](/docs/cookbook/resilience).

## Resolve for `connect()`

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

`TcpStream.connect_async` is generic over any `ToSocketAddrs` target,
so in most code you do not need to call `resolve_async` directly:

```verum
mount core.net.TcpStream;

async fn connect_direct() -> Result<TcpStream, core.io.IoError> {
    // Implicit DNS resolution + connect:
    TcpStream.connect_async("example.com:443").await
}
```

Behind the scenes, `ToSocketAddrs` resolves the hostname, tries each
resulting address in order, and returns the first successful socket.

### Happy-eyeballs connect

:::caution{title="Not available"}
Happy-eyeballs (RFC 8305 — racing IPv4 and IPv6 with a head start for
IPv6) is not implemented. Neither `TcpStream.connect_happy_eyeballs_async`
nor `HappyEyeballsOptions` exists in `core.net`.

`TcpStream.connect` and `TcpStream.connect_async` resolve through
`ToSocketAddrs` and try the returned addresses sequentially:

```verum
mount core.net.TcpStream;

async fn connect_examples() -> Result<(), core.io.IoError> {
    let _sync_stream = TcpStream.connect((&"example.com", 443))?;
    let _async_stream = TcpStream.connect_async((&"example.com", 443)).await?;
    Result.Ok(())
}
```

Because the walk is sequential, an unreachable address incurs its full
connect timeout before the next address is attempted. If you need
parallel address racing, race the candidate connects explicitly with
`select`.
:::

## Custom resolver

Use a `Resolver` when you need:

- A specific set of nameservers.
- A non-default timeout or retry budget.
- Record types beyond A and AAAA.

```verum
mount core.net.{Ipv4Addr, Resolver};

fn build_resolver() -> Resolver {
    Resolver.new()
        .nameserver_ip(Ipv4Addr.new(1, 1, 1, 1))   // Cloudflare
        .nameserver_ip(Ipv4Addr.new(8, 8, 8, 8))   // Google
        .timeout_ms(3_000)
        .retries(2)
        .use_tcp(false)          // UDP first, TCP fallback on truncation
        .search_domain("corp.internal")
        .ndots(1)
}
```

The builder surface on `Resolver` is `new`, `system`, `nameserver`,
`nameserver_ip`, `timeout_ms`, `retries`, `search_domain`, `ndots`,
and `use_tcp`. DNSSEC validation and per-resolver caching are not
included.

### Record types

All query methods on `Resolver` are **synchronous**. None of the three
async free functions (`lookup_host_async`, `lookup_addr_async`,
`resolve_async`) takes a `Resolver`. Call these methods directly or
offload them from an async executor with `spawn_blocking`:

```verum
mount core.net.{DnsError, IpAddr, Resolver};

fn query_records(resolver: &Resolver, addr: &IpAddr) -> Result<(), DnsError> {
    // A + AAAA together
    let _ips: List<IpAddr> = resolver.lookup(&"example.com")?;

    // MX — (priority, exchange)
    let mxs: List<(Int, Text)> = resolver.lookup_mx(&"example.com")?;
    for (priority, exchange) in &mxs {
        print(f"{priority} {exchange}");
    }

    // TXT
    let _txts: List<Text> = resolver.lookup_txt(&"_dmarc.example.com")?;

    // SRV — full assembled service name; returns (priority, weight, port, target)
    let _srv: List<(Int, Int, Int, Text)> = resolver.lookup_srv(&"_imap._tcp.example.com")?;

    // NS
    let _ns: List<Text> = resolver.lookup_ns(&"example.com")?;

    // PTR — reverse lookup
    let _name: Text = resolver.lookup_ptr(addr)?;
    Result.Ok(())
}
```

CNAME and SOA have no dedicated convenience method; request them through
the general `query` method.

### Arbitrary query type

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

`DnsRecordType` has ten variants: `A`, `AAAA`, `CNAME`, `MX`, `TXT`,
`NS`, `PTR`, `SRV`, `SOA`, and `ANY`. Each `DnsRecordEntry` pairs a
`record: DnsRecord` with its `ttl: Int` in seconds.

## Caching

:::caution{title="No built-in DNS cache"}
`core.net.dns` does not maintain an internal response cache. Every call
to `lookup`, `query`, or the free lookup functions queries a nameserver
directly.

If your application needs DNS caching, store results in your own cache
(for example, keyed by `(hostname, DnsRecordType)` and expired using the
`ttl` field returned on each `DnsRecordEntry`).
:::

## DNS-over-HTTPS (DoH)

:::caution{title="Not available"}
`core.net.dns` does not include a DNS-over-HTTPS (DoH) transport.
`Resolver` communicates over plain UDP with TCP fallback (or TCP directly
via `.use_tcp(true)`). If you need DoH, encode wire messages and issue
HTTPS requests using [`Http1Client`](/docs/cookbook/http-client) against
your chosen DoH endpoint.
:::

## Validation helpers

`core.net.dns` exports `is_ip_address(&Text) -> Bool` and
`is_valid_domain(&Text) -> Bool` so you can avoid issuing DNS queries
for IP literals or malformed hostnames:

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

## Bulk resolution with backpressure

To resolve many hostnames concurrently without overwhelming the
nameserver, bound concurrency with `core.async.semaphore.AsyncSemaphore`
inside a `nursery` and guard the shared output map with `Mutex`:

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

## DNS errors

`core.net.dns.DnsError` defines 13 variants:

| `DnsError` variant | Meaning |
|---|---|
| `NotFound` | Domain does not exist (`NXDOMAIN`). |
| `HostNotFound` | Host could not be found. |
| `TryAgain` | Temporary lookup failure; safe to retry. |
| `NoRecovery` | Non-recoverable resolver error. |
| `NoData` | Valid domain name, but no records of the requested type. |
| `Timeout` | No response received within the configured timeout. |
| `ServerError` | Nameserver error (`SERVFAIL` / `NOTIMP`). |
| `InvalidName` | Syntactically invalid domain name. |
| `InvalidResponse` | Malformed DNS response (`FORMERR` or decode failure). |
| `NetworkError(Text)` | Underlying socket or network failure. |
| `Truncated` | UDP response was truncated (`TC` flag) and requires TCP. |
| `Refused` | Nameserver refused the query (`REFUSED`). |
| `Other(Text)` | Any other DNS failure with a descriptive message. |

## Testing

:::caution{title="No built-in mock context"}
`core.net.dns` does not ship a `MockResolver`, and `Resolver` is a plain
value rather than a dependency-injection `context`.
:::

Point a `Resolver` at a fixture nameserver on loopback for offline
testing:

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
        // Against an unbound loopback port, the OS may return a network
        // error rather than `Timeout`; handle the actual error variant.
        Result.Err(err) => print(f"lookup failed: {err}"),
    }
}
```

The free functions (`lookup_host`, `lookup_addr`, `resolve`, and their
`_async` counterparts) read the system resolver configuration and cannot
be redirected to a fixture nameserver; use a configured `Resolver` when
tests must stay off the public network.

## See also

- **[`stdlib/net`](/docs/stdlib/net)** — full resolver API and record
  types.
- **[TCP echo server](/docs/cookbook/tcp)** — uses `ToSocketAddrs`
  resolution.
- **[HTTP client](/docs/cookbook/http-client)** — uses DNS resolution
  under the hood.
- **[Resilience](/docs/cookbook/resilience)** — retry and circuit
  breaker patterns around network calls.
