---
title: "DNS 조회"
description: "비동기 조회와 커스텀 리졸버를 사용하여 호스트 이름(A, AAAA, MX, TXT, SRV, CNAME, PTR)을 해석합니다."
locale: "ko"
canonicalId: "cookbook/dns"
canonicalSha256: "cbde6aa56a56f1e0"
slug: "/ko/docs/cookbook/dns"
---

# DNS 조회 {#dns-lookup}

Verum은 순수 Verum DNS 클라이언트(TCP 폴백을 지원하는 UDP 기반 RFC 1035)를 기본 제공하며, 그 프로토콜 구현에는 libc `getaddrinfo`가 필요하지 않습니다. 기저 호스트 인터프리터의 소켓 경로는 libc를 사용할 수 있으나, 생성되는 AOT 전송 계층은 [엄격한 타겟 경계](/ko/docs/architecture/no-libc-architecture)를 준수해야 합니다. 비동기 자유 함수들은 비동기 런타임에 참여하며 타임아웃과 구조적 동시성을 따릅니다.

## 빠른 시작 {#quick-start}

외부 네트워크 의존성 없이 오프라인으로 커스텀 순수 Verum `Resolver`를 구성하고 타입이 지정된 `DnsRecord` 값을 검사합니다:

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

## 정방향 해석 {#forward-resolution}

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

출력:

```text
example.com -> 93.184.216.34
example.com -> 2606:2800:220:1:248:1893:25c8:1946
```

`lookup_host_async(host)`는 A와 AAAA 레코드를 모두 `List<IpAddr>`로 반환합니다. 주소 패밀리별 함수는 동기식이며, `lookup_host_v4_async`나 `lookup_host_v6_async`는 존재하지 않습니다:

```verum
fn lookup_families(host: &Text) -> Result<(List<Ipv4Addr>, List<Ipv6Addr>), DnsError> {
    let v4 = lookup_host_v4(host)?;
    let v6 = lookup_host_v6(host)?;
    Result.Ok((v4, v6))
}
```

`core.net.dns`의 비동기 API 표면은 `lookup_host_async`, `lookup_addr_async`, `resolve_async` 세 개의 자유 함수로 구성됩니다. 모든 `Resolver` 메서드를 포함해 모듈 내 다른 모든 함수는 동기식입니다.

## 역방향 해석 (PTR) {#reverse-resolution-ptr}

```verum
mount core.net.{IpAddr, Ipv4Addr, lookup_addr_async};

async fn print_ptr() {
    let addr = IpAddr.V4(Ipv4Addr.new(1, 1, 1, 1));
    match lookup_addr_async(&addr).await {
        Result.Ok(name) => print(f"{addr} -> {name}"),
        Result.Err(e)   => eprint(f"dns: {e:?}"),
    }
}
// 출력: 1.1.1.1 -> one.one.one.one
```

PTR 조회는 대부분의 공용 리졸버에서 속도 제한(rate limit)이 걸려 있습니다. 대량 역방향 해석이 필요하다면 백오프를 적용해 재시도하십시오 — [복원력(Resilience)](/ko/docs/cookbook/resilience)을 참조하십시오.

## `connect()`를 위한 해석 {#resolve-for-connect}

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

`TcpStream.connect_async`는 모든 `ToSocketAddrs` 대상에 대해 제네릭이므로 대부분의 코드에서는 `resolve_async`를 직접 호출할 필요가 없습니다:

```verum
mount core.net.TcpStream;

async fn connect_direct() -> Result<TcpStream, core.io.IoError> {
    // 암묵적 DNS 해석 + 연결:
    TcpStream.connect_async("example.com:443").await
}
```

내부적으로 `ToSocketAddrs`가 호스트 이름을 해석하고 결과 주소를 순서대로 시도하여 첫 번째로 성공한 소켓을 반환합니다.

### 해피 아이볼즈(Happy-eyeballs) 연결 {#happy-eyeballs-connect}

:::caution{title="사용 불가"}
해피 아이볼즈(RFC 8305 — IPv6에 우선권을 두고 IPv4와 IPv6을 경합시키는 방식)는 구현되어 있지 않습니다. `core.net`에는 `TcpStream.connect_happy_eyeballs_async`도 `HappyEyeballsOptions`도 존재하지 않습니다.

`TcpStream.connect`와 `TcpStream.connect_async`는 `ToSocketAddrs`를 통해 해석한 뒤 반환된 주소를 순차적으로 시도합니다:

```verum
mount core.net.TcpStream;

async fn connect_examples() -> Result<(), core.io.IoError> {
    let _sync_stream = TcpStream.connect((&"example.com", 443))?;
    let _async_stream = TcpStream.connect_async((&"example.com", 443)).await?;
    Result.Ok(())
}
```

순회 방식이 순차적이므로, 도달할 수 없는 주소는 다음 주소를 시도하기 전에 전체 연결 타임아웃을 소진합니다. 병렬 주소 경합이 필요하다면 `select`로 후보 연결들을 명시적으로 경합시키십시오.
:::

## 커스텀 리졸버 {#custom-resolver}

다음이 필요한 경우 `Resolver`를 사용하십시오:

- 특정 네임서버 집합.
- 기본값이 아닌 타임아웃이나 재시도 예산.
- A와 AAAA 이외의 레코드 타입.

```verum
mount core.net.{Ipv4Addr, Resolver};

fn build_resolver() -> Resolver {
    Resolver.new()
        .nameserver_ip(Ipv4Addr.new(1, 1, 1, 1))   // Cloudflare
        .nameserver_ip(Ipv4Addr.new(8, 8, 8, 8))   // Google
        .timeout_ms(3_000)
        .retries(2)
        .use_tcp(false)          // UDP 우선, 잘림(truncation) 시 TCP 폴백
        .search_domain("corp.internal")
        .ndots(1)
}
```

`Resolver`의 빌더 API 표면은 `new`, `system`, `nameserver`, `nameserver_ip`, `timeout_ms`, `retries`, `search_domain`, `ndots`, `use_tcp`입니다. DNSSEC 검증과 리졸버별 캐싱은 포함되어 있지 않습니다.

### 레코드 타입 {#record-types}

`Resolver`의 모든 질의 메서드는 **동기식**입니다. 세 개의 비동기 자유 함수(`lookup_host_async`, `lookup_addr_async`, `resolve_async`) 중 어느 것도 `Resolver`를 받지 않습니다. 이 메서드들을 직접 호출하거나 비동기 실행기에서 `spawn_blocking`으로 오프로드하십시오:

```verum
mount core.net.{DnsError, IpAddr, Resolver};

fn query_records(resolver: &Resolver, addr: &IpAddr) -> Result<(), DnsError> {
    // A + AAAA 함께 조회
    let _ips: List<IpAddr> = resolver.lookup(&"example.com")?;

    // MX — (priority, exchange)
    let mxs: List<(Int, Text)> = resolver.lookup_mx(&"example.com")?;
    for (priority, exchange) in &mxs {
        print(f"{priority} {exchange}");
    }

    // TXT
    let _txts: List<Text> = resolver.lookup_txt(&"_dmarc.example.com")?;

    // SRV — 완전히 조립된 서비스 이름; (priority, weight, port, target) 반환
    let _srv: List<(Int, Int, Int, Text)> = resolver.lookup_srv(&"_imap._tcp.example.com")?;

    // NS
    let _ns: List<Text> = resolver.lookup_ns(&"example.com")?;

    // PTR — 역방향 조회
    let _name: Text = resolver.lookup_ptr(addr)?;
    Result.Ok(())
}
```

CNAME과 SOA에는 전용 편의 메서드가 없으므로 범용 `query` 메서드를 통해 요청하십시오.

### 임의의 질의 타입 {#arbitrary-query-type}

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

`DnsRecordType`에는 `A`, `AAAA`, `CNAME`, `MX`, `TXT`, `NS`, `PTR`, `SRV`, `SOA`, `ANY` 열 가지 배리언트가 있습니다. 각 `DnsRecordEntry`는 `record: DnsRecord`와 초 단위 `ttl: Int`를 쌍으로 가집니다.

## 캐싱 {#caching}

:::caution{title="내장 DNS 캐시 없음"}
`core.net.dns`는 내부 응답 캐시를 유지하지 않습니다. `lookup`, `query`, 또는 자유 조회 함수를 호출할 때마다 네임서버에 직접 질의합니다.

애플리케이션에 DNS 캐싱이 필요하다면 각 `DnsRecordEntry`에서 반환되는 `ttl` 필드를 사용해 만료되도록 하여 자체 캐시(예: `(hostname, DnsRecordType)`를 키로 사용)에 결과를 저장하십시오.
:::

## DNS-over-HTTPS (DoH) {#dns-over-https-doh}

:::caution{title="사용 불가"}
`core.net.dns`는 DNS-over-HTTPS (DoH) 전송을 포함하지 않습니다. `Resolver`는 TCP 폴백이 있는 일반 UDP(또는 `.use_tcp(true)`를 통한 직접 TCP)로 통신합니다. DoH가 필요하다면 선택한 DoH 엔드포인트에 대해 와이어 메시지를 인코딩하고 [`Http1Client`](/ko/docs/cookbook/http-client)를 사용해 HTTPS 요청을 보내십시오.
:::

## 검증 도우미 {#validation-helpers}

`core.net.dns`는 IP 리터럴이나 잘못된 형식의 호스트 이름에 대해 DNS 질의를 보내지 않도록 `is_ip_address(&Text) -> Bool`과 `is_valid_domain(&Text) -> Bool`을 내보냅니다:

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

## 배압을 적용한 대량 해석 {#bulk-resolution-with-backpressure}

네임서버에 과부하를 주지 않으면서 많은 호스트 이름을 동시에 해석하려면 `nursery` 내부에서 `core.async.semaphore.AsyncSemaphore`로 동시성을 제한하고 `Mutex`로 공유 출력 맵을 보호하십시오:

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

## DNS 오류 {#dns-errors}

`core.net.dns.DnsError`는 13개의 배리언트를 정의합니다:

| `DnsError` 배리언트 | 의미 |
|---|---|
| `NotFound` | 도메인이 존재하지 않습니다 (`NXDOMAIN`). |
| `HostNotFound` | 호스트를 찾을 수 없습니다. |
| `TryAgain` | 일시적인 조회 실패입니다. 재시도해도 안전합니다. |
| `NoRecovery` | 복구할 수 없는 리졸버 오류입니다. |
| `NoData` | 유효한 도메인 이름이지만 요청한 타입의 레코드가 없습니다. |
| `Timeout` | 설정된 타임아웃 내에 응답을 받지 못했습니다. |
| `ServerError` | 네임서버 오류입니다 (`SERVFAIL` / `NOTIMP`). |
| `InvalidName` | 문법적으로 잘못된 도메인 이름입니다. |
| `InvalidResponse` | 잘못된 형식의 DNS 응답입니다 (`FORMERR` 또는 디코딩 실패). |
| `NetworkError(Text)` | 기저 소켓 또는 네트워크 실패입니다. |
| `Truncated` | UDP 응답이 잘렸으며(`TC` 플래그) TCP가 필요합니다. |
| `Refused` | 네임서버가 질의를 거부했습니다 (`REFUSED`). |
| `Other(Text)` | 설명 메시지가 포함된 기타 모든 DNS 실패입니다. |

## 테스트 {#testing}

:::caution{title="내장 모의 컨텍스트 없음"}
`core.net.dns`는 `MockResolver`를 제공하지 않으며, `Resolver`는 의존성 주입 `context`가 아닌 일반 값입니다.
:::

오프라인 테스트를 위해서는 루프백에 띄운 테스트용 네임서버를 `Resolver`가 가리키도록 지정하십시오:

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
        // 바인딩되지 않은 루프백 포트에 대해서는 OS가 `Timeout` 대신 네트워크 오류를
        // 반환할 수 있으므로 실제 오류 배리언트를 처리하십시오.
        Result.Err(err) => print(f"lookup failed: {err}"),
    }
}
```

자유 함수들(`lookup_host`, `lookup_addr`, `resolve` 및 그 `_async` 대응 함수들)은 시스템 리졸버 설정을 읽으며 테스트용 네임서버로 방향을 바꿀 수 없습니다. 테스트가 공용 네트워크를 타지 않아야 할 때는 설정된 `Resolver`를 사용하십시오.

## 참고 {#see-also}

- **[`stdlib/net`](/ko/docs/stdlib/net)** — 전체 리졸버 API 및 레코드 타입.
- **[TCP 에코 서버](/ko/docs/cookbook/tcp)** — `ToSocketAddrs` 해석을 사용합니다.
- **[HTTP 클라이언트](/ko/docs/cookbook/http-client)** — 내부적으로 DNS 해석을 사용합니다.
- **[복원력(Resilience)](/ko/docs/cookbook/resilience)** — 네트워크 호출 주변의 재시도 및 서킷 브레이커 패턴.
