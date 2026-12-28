---
title: "DNS çözümleme"
description: "Ana bilgisayar adlarını çözümleyin — A, AAAA, MX, TXT, SRV, CNAME, PTR — eşzamansız sorgular ve özel çözümleyicilerle."
locale: "tr"
canonicalId: "cookbook/dns"
canonicalSha256: "cbde6aa56a56f1e0"
slug: "/tr/docs/cookbook/dns"
---

# DNS çözümleme {#dns-lookup}

Verum, protokol uygulaması libc `getaddrinfo` gerektirmeyen, saf Verum ile
yazılmış bir DNS istemcisi (TCP yedekli UDP üzerinden RFC 1035) sunar.
Alttaki konak yorumlayıcı soket yolu libc kullanabilir; üretilen AOT
aktarımı [katı hedef sınırına](/tr/docs/architecture/no-libc-architecture)
uymalıdır. Eşzamansız serbest işlevler async çalışma zamanına katılır ve
zaman aşımları ile yapılandırılmış eşzamanlılığa saygı duyar.

## Hızlı Başlangıç {#quick-start}

Harici ağ bağımlılıkları olmadan çevrimdışı olarak özel bir saf Verum `Resolver`
yapılandırın ve türlendirilmiş bir `DnsRecord` değerini inceleyin:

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

## İleri yönlü çözümleme {#forward-resolution}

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

Çıktı:

```text
example.com -> 93.184.216.34
example.com -> 2606:2800:220:1:248:1893:25c8:1946
```

`lookup_host_async(host)`, hem A hem de AAAA kayıtlarını `List<IpAddr>`
olarak döndürür. Aileye özgü işlevler eşzamanlıdır — `lookup_host_v4_async`
veya `lookup_host_v6_async` yoktur:

```verum
fn lookup_families(host: &Text) -> Result<(List<Ipv4Addr>, List<Ipv6Addr>), DnsError> {
    let v4 = lookup_host_v4(host)?;
    let v6 = lookup_host_v6(host)?;
    Result.Ok((v4, v6))
}
```

`core.net.dns` modülünün eşzamansız yüzeyi üç serbest işlevden oluşur —
`lookup_host_async`, `lookup_addr_async` ve `resolve_async`. Modüldeki her
`Resolver` yöntemi dahil diğer tüm işlevler eşzamanlıdır.

## Ters çözümleme (PTR) {#reverse-resolution-ptr}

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

PTR sorguları çoğu genel çözümleyici tarafından hız sınırına tabi tutulur.
Toplu ters çözümlemeye ihtiyacınız varsa geri çekilme (backoff) ile yeniden
deneyin — bkz. [Dayanıklılık (Resilience)](/tr/docs/cookbook/resilience).

## `connect()` için çözümleme {#resolve-for-connect}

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

`TcpStream.connect_async`, herhangi bir `ToSocketAddrs` hedefi üzerinde
jeneriktir; bu nedenle çoğu kodda `resolve_async` işlevini doğrudan çağırmanız
gerekmez:

```verum
mount core.net.TcpStream;

async fn connect_direct() -> Result<TcpStream, core.io.IoError> {
    // Örtük DNS çözümleme + bağlantı:
    TcpStream.connect_async("example.com:443").await
}
```

Perde arkasında `ToSocketAddrs` ana bilgisayar adını çözümler, ortaya çıkan
her adresi sırayla dener ve ilk başarılı soketi döndürür.

### Happy-eyeballs bağlantısı {#happy-eyeballs-connect}

:::caution{title="Kullanılabilir değil"}
Happy-eyeballs (RFC 8305 — IPv6'ya öncelik tanıyarak IPv4 ve IPv6'yı
yarıştırma) uygulanmamıştır. `core.net` içinde ne
`TcpStream.connect_happy_eyeballs_async` ne de `HappyEyeballsOptions`
mevcuttur.

`TcpStream.connect` ve `TcpStream.connect_async`, `ToSocketAddrs` üzerinden
çözümler ve döndürülen adresleri sırayla dener:

```verum
mount core.net.TcpStream;

async fn connect_examples() -> Result<(), core.io.IoError> {
    let _sync_stream = TcpStream.connect((&"example.com", 443))?;
    let _async_stream = TcpStream.connect_async((&"example.com", 443)).await?;
    Result.Ok(())
}
```

Gezinme sıralı olduğu için erişilemeyen bir adres, bir sonraki adres
denenmeden önce tam bağlantı zaman aşımına uğrar. Paralel adres yarışına
ihtiyacınız varsa, aday bağlantıları `select` ile açıkça yarıştırın.
:::

## Özel çözümleyici {#custom-resolver}

Şunlara ihtiyaç duyduğunuzda bir `Resolver` kullanın:

- Belirli bir ad sunucusu (nameserver) kümesi.
- Varsayılan olmayan bir zaman aşımı veya yeniden deneme bütçesi.
- A ve AAAA dışındaki kayıt türleri.

```verum
mount core.net.{Ipv4Addr, Resolver};

fn build_resolver() -> Resolver {
    Resolver.new()
        .nameserver_ip(Ipv4Addr.new(1, 1, 1, 1))   // Cloudflare
        .nameserver_ip(Ipv4Addr.new(8, 8, 8, 8))   // Google
        .timeout_ms(3_000)
        .retries(2)
        .use_tcp(false)          // Önce UDP, kesilme (truncation) durumunda TCP yedeği
        .search_domain("corp.internal")
        .ndots(1)
}
```

`Resolver` üzerindeki oluşturucu (builder) yüzeyi `new`, `system`,
`nameserver`, `nameserver_ip`, `timeout_ms`, `retries`, `search_domain`,
`ndots` ve `use_tcp`'dir. DNSSEC doğrulaması ve çözümleyici başına
önbellekleme dahil değildir.

### Kayıt türleri {#record-types}

`Resolver` üzerindeki tüm sorgu yöntemleri **eşzamanlıdır**. Üç eşzamansız
serbest işlevden (`lookup_host_async`, `lookup_addr_async`, `resolve_async`)
hiçbiri bir `Resolver` almaz. Bu yöntemleri doğrudan çağırın veya bir async
yürütücüden `spawn_blocking` ile başka bir iş parçacığına devredin:

```verum
mount core.net.{DnsError, IpAddr, Resolver};

fn query_records(resolver: &Resolver, addr: &IpAddr) -> Result<(), DnsError> {
    // A + AAAA birlikte
    let _ips: List<IpAddr> = resolver.lookup(&"example.com")?;

    // MX — (öncelik, posta sunucusu)
    let mxs: List<(Int, Text)> = resolver.lookup_mx(&"example.com")?;
    for (priority, exchange) in &mxs {
        print(f"{priority} {exchange}");
    }

    // TXT
    let _txts: List<Text> = resolver.lookup_txt(&"_dmarc.example.com")?;

    // SRV — tam birleştirilmiş servis adı; (priority, weight, port, target) döndürür
    let _srv: List<(Int, Int, Int, Text)> = resolver.lookup_srv(&"_imap._tcp.example.com")?;

    // NS
    let _ns: List<Text> = resolver.lookup_ns(&"example.com")?;

    // PTR — ters arama
    let _name: Text = resolver.lookup_ptr(addr)?;
    Result.Ok(())
}
```

CNAME ve SOA için özel bir kolaylık yöntemi yoktur; bunları genel `query`
yöntemi üzerinden isteyin.

### İsteğe bağlı sorgu türü {#arbitrary-query-type}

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

`DnsRecordType` on varyanta sahiptir: `A`, `AAAA`, `CNAME`, `MX`, `TXT`,
`NS`, `PTR`, `SRV`, `SOA` ve `ANY`. Her `DnsRecordEntry`, bir
`record: DnsRecord` kaydını saniye cinsinden `ttl: Int` değeriyle eşler.

## Önbellekleme {#caching}

:::caution{title="Yerleşik DNS önbelleği yok"}
`core.net.dns` dahili bir yanıt önbelleği tutmaz. `lookup`, `query` veya
serbest arama işlevlerine yapılan her çağrı doğrudan bir ad sunucusunu
sorgular.

Uygulamanız DNS önbelleklemesine ihtiyaç duyuyorsa, sonuçları kendi
önbelleğinizde saklayın (örneğin `(hostname, DnsRecordType)` ile anahtarlayıp
her `DnsRecordEntry` üzerinde döndürülen `ttl` alanını kullanarak süresini
sonlandırın).
:::

## HTTPS üzerinden DNS (DoH) {#dns-over-https-doh}

:::caution{title="Kullanılabilir değil"}
`core.net.dns`, HTTPS üzerinden DNS (DoH) aktarımı içermez. `Resolver`
TCP yedekli düz UDP üzerinden (veya `.use_tcp(true)` ile doğrudan TCP
üzerinden) iletişim kurar. DoH'a ihtiyacınız varsa, kablo iletilerini
kodlayın ve seçtiğiniz DoH uç noktasına karşı
[`Http1Client`](/tr/docs/cookbook/http-client) kullanarak HTTPS istekleri
gönderin.
:::

## Doğrulama yardımcıları {#validation-helpers}

`core.net.dns`, IP sabitleri veya hatalı biçimlendirilmiş ana bilgisayar
adları için DNS sorguları göndermekten kaçınabilmeniz amacıyla
`is_ip_address(&Text) -> Bool` ve `is_valid_domain(&Text) -> Bool`
işlevlerini dışa aktarır:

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

## Geri basınçla toplu çözümleme {#bulk-resolution-with-backpressure}

Ad sunucusunu boğmadan birçok ana bilgisayar adını eşzamanlı olarak
çözümlemek için bir `nursery` içinde `core.async.semaphore.AsyncSemaphore`
ile eşzamanlılığı sınırlayın ve paylaşılan çıktı eşlemini `Mutex` ile koruyun:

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

## DNS hataları {#dns-errors}

`core.net.dns.DnsError` 13 varyant tanımlar:

| `DnsError` varyantı | Anlamı |
|---|---|
| `NotFound` | Alan adı mevcut değil (`NXDOMAIN`). |
| `HostNotFound` | Ana bilgisayar bulunamadı. |
| `TryAgain` | Geçici arama hatası; yeniden denemek güvenli. |
| `NoRecovery` | Kurtarılamayan çözümleyici hatası. |
| `NoData` | Geçerli alan adı, ancak istenen türde kayıt yok. |
| `Timeout` | Yapılandırılan zaman aşımı içinde yanıt alınamadı. |
| `ServerError` | Ad sunucusu hatası (`SERVFAIL` / `NOTIMP`). |
| `InvalidName` | Sözdizimsel olarak geçersiz alan adı. |
| `InvalidResponse` | Hatalı biçimlendirilmiş DNS yanıtı (`FORMERR` veya kod çözme hatası). |
| `NetworkError(Text)` | Altta yatan soket veya ağ hatası. |
| `Truncated` | UDP yanıtı kesildi (`TC` bayrağı) ve TCP gerektiriyor. |
| `Refused` | Ad sunucusu sorguyu reddetti (`REFUSED`). |
| `Other(Text)` | Açıklayıcı bir iletiyle birlikte başka herhangi bir DNS hatası. |

## Test etme {#testing}

:::caution{title="Yerleşik sahte (mock) bağlam yok"}
`core.net.dns` bir `MockResolver` sunmaz ve `Resolver`, bir bağımlılık
enjeksiyonu `context`'i yerine düz bir değerdir.
:::

Çevrimdışı test için bir `Resolver` nesnesini geri döngü (loopback)
üzerindeki bir test ad sunucusuna yönlendirin:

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
        // Bağlanmamış bir geri döngü bağlantı noktasına karşı işletim sistemi
        // `Timeout` yerine bir ağ hatası döndürebilir; gerçek hata varyantını işleyin.
        Result.Err(err) => print(f"lookup failed: {err}"),
    }
}
```

Serbest işlevler (`lookup_host`, `lookup_addr`, `resolve` ve bunların
`_async` karşılıkları) sistem çözümleyici yapılandırmasını okur ve bir
test ad sunucusuna yönlendirilemez; testlerin genel ağdan uzak durması
gerektiğinde yapılandırılmış bir `Resolver` kullanın.

## Ayrıca bakınız {#see-also}

- **[`stdlib/net`](/tr/docs/stdlib/net)** — tam çözümleyici API'si ve kayıt
  türleri.
- **[TCP yankı sunucusu](/tr/docs/cookbook/tcp)** — `ToSocketAddrs`
  çözümlemesini kullanır.
- **[HTTP istemcisi](/tr/docs/cookbook/http-client)** — arka planda DNS
  çözümlemesi kullanır.
- **[Dayanıklılık (Resilience)](/tr/docs/cookbook/resilience)** — ağ çağrıları
  etrafında yeniden deneme ve devre kesici örüntüleri.
