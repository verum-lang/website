---
title: "DNS-пошук"
description: "Розв'язання імен хостів — A, AAAA, MX, TXT, SRV, CNAME, PTR — за допомогою асинхронних запитів і власних резолверів."
locale: "uk"
canonicalId: "cookbook/dns"
canonicalSha256: "cbde6aa56a56f1e0"
slug: "/uk/docs/cookbook/dns"
---

# DNS-пошук {#dns-lookup}

Verum постачає клієнт DNS, написаний повністю на Verum (RFC 1035 поверх UDP із резервним TCP),
протокольна реалізація якого не потребує `getaddrinfo` із libc.
Нижній шлях сокетів інтерпретатора хоста може використовувати libc; згенерований AOT-транспорт
повинен дотримуватися [суворої межі цільової платформи](/uk/docs/architecture/no-libc-architecture).
Асинхронні вільні функції беруть участь в асинхронному середовищі виконання та поважають
тайм-аути й структуровану конкурентність.

## Швидкий старт {#quick-start}

Налаштуйте власний `Resolver` на чистому Verum і перевірте типізоване значення
`DnsRecord` локально без зовнішніх мережевих залежностей:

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

## Пряме розв'язання {#forward-resolution}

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

Вивід:

```text
example.com -> 93.184.216.34
example.com -> 2606:2800:220:1:248:1893:25c8:1946
```

`lookup_host_async(host)` повертає обидва типи записів — A та AAAA — у вигляді
`List<IpAddr>`. Функції для конкретних сімейств адрес є синхронними —
`lookup_host_v4_async` і `lookup_host_v6_async` не існують:

```verum
fn lookup_families(host: &Text) -> Result<(List<Ipv4Addr>, List<Ipv6Addr>), DnsError> {
    let v4 = lookup_host_v4(host)?;
    let v6 = lookup_host_v6(host)?;
    Result.Ok((v4, v6))
}
```

Асинхронна поверхня `core.net.dns` складається з трьох вільних функцій —
`lookup_host_async`, `lookup_addr_async` та `resolve_async`. Усі
інші функції модуля, включно з кожним методом `Resolver`, є
синхронними.

## Зворотне розв'язання (PTR) {#reverse-resolution-ptr}

```verum
mount core.net.{IpAddr, Ipv4Addr, lookup_addr_async};

async fn print_ptr() {
    let addr = IpAddr.V4(Ipv4Addr.new(1, 1, 1, 1));
    match lookup_addr_async(&addr).await {
        Result.Ok(name) => print(f"{addr} -> {name}"),
        Result.Err(e)   => eprint(f"dns: {e:?}"),
    }
}
// Вивід: 1.1.1.1 -> one.one.one.one
```

Більшість публічних резолверів обмежують частоту PTR-запитів. Якщо потрібне
масове зворотне розв'язання, використовуйте повторні спроби з відступом — дивіться
[Відмовостійкість](/uk/docs/cookbook/resilience).

## Розв'язання для `connect()` {#resolve-for-connect}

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

`TcpStream.connect_async` узагальнений над будь-якою ціллю `ToSocketAddrs`,
тому в більшості коду викликати `resolve_async` напряму не потрібно:

```verum
mount core.net.TcpStream;

async fn connect_direct() -> Result<TcpStream, core.io.IoError> {
    // Неявне DNS-розв'язання + підключення:
    TcpStream.connect_async("example.com:443").await
}
```

За лаштунками `ToSocketAddrs` розв'язує ім'я хоста, по черзі пробує кожну
отриману адресу й повертає перший успішний сокет.

### Підключення Happy Eyeballs {#happy-eyeballs-connect}

:::caution{title="Недоступно"}
Happy Eyeballs (RFC 8305 — перегони IPv4 та IPv6 із форою для
IPv6) не реалізовано. У `core.net` немає ані `TcpStream.connect_happy_eyeballs_async`,
ані `HappyEyeballsOptions`.

`TcpStream.connect` і `TcpStream.connect_async` виконують розв'язання через
`ToSocketAddrs` і пробують повернуті адреси послідовно:

```verum
mount core.net.TcpStream;

async fn connect_examples() -> Result<(), core.io.IoError> {
    let _sync_stream = TcpStream.connect((&"example.com", 443))?;
    let _async_stream = TcpStream.connect_async((&"example.com", 443)).await?;
    Result.Ok(())
}
```

Оскільки обхід є послідовним, недосяжна адреса витрачає повний
тайм-аут підключення перед спробою наступної адреси. Якщо потрібні
паралельні перегони адрес, запускайте спроби підключення явно за допомогою
`select`.
:::

## Власний резолвер {#custom-resolver}

Використовуйте `Resolver`, коли вам потрібно:

- Конкретний набір серверів імен.
- Нестандартний тайм-аут або бюджет повторних спроб.
- Типи записів, окрім A та AAAA.

```verum
mount core.net.{Ipv4Addr, Resolver};

fn build_resolver() -> Resolver {
    Resolver.new()
        .nameserver_ip(Ipv4Addr.new(1, 1, 1, 1))   // Cloudflare
        .nameserver_ip(Ipv4Addr.new(8, 8, 8, 8))   // Google
        .timeout_ms(3_000)
        .retries(2)
        .use_tcp(false)          // спершу UDP, резервний TCP при обрізанні відповіді
        .search_domain("corp.internal")
        .ndots(1)
}
```

Поверхня будівника `Resolver` включає `new`, `system`, `nameserver`,
`nameserver_ip`, `timeout_ms`, `retries`, `search_domain`, `ndots`
та `use_tcp`. Перевірка DNSSEC і кешування на рівні резолвера не
включені.

### Типи записів {#record-types}

Усі методи запитів `Resolver` є **синхронними**. Жодна з трьох
асинхронних вільних функцій (`lookup_host_async`, `lookup_addr_async`,
`resolve_async`) не приймає `Resolver`. Викликайте ці методи напряму або
виносьте їх за межі асинхронного виконавця через `spawn_blocking`:

```verum
mount core.net.{DnsError, IpAddr, Resolver};

fn query_records(resolver: &Resolver, addr: &IpAddr) -> Result<(), DnsError> {
    // A + AAAA разом
    let _ips: List<IpAddr> = resolver.lookup(&"example.com")?;

    // MX — (пріоритет, хост обміну)
    let mxs: List<(Int, Text)> = resolver.lookup_mx(&"example.com")?;
    for (priority, exchange) in &mxs {
        print(f"{priority} {exchange}");
    }

    // TXT
    let _txts: List<Text> = resolver.lookup_txt(&"_dmarc.example.com")?;

    // SRV — повне зібране ім'я сервісу; повертає (пріоритет, вага, порт, ціль)
    let _srv: List<(Int, Int, Int, Text)> = resolver.lookup_srv(&"_imap._tcp.example.com")?;

    // NS
    let _ns: List<Text> = resolver.lookup_ns(&"example.com")?;

    // PTR — зворотний пошук
    let _name: Text = resolver.lookup_ptr(addr)?;
    Result.Ok(())
}
```

CNAME та SOA не мають окремого зручного методу; запитуйте їх через
загальний метод `query`.

### Довільний тип запиту {#arbitrary-query-type}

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

`DnsRecordType` має десять варіантів: `A`, `AAAA`, `CNAME`, `MX`, `TXT`,
`NS`, `PTR`, `SRV`, `SOA` та `ANY`. Кожен `DnsRecordEntry` поєднує
`record: DnsRecord` із його `ttl: Int` у секундах.

## Кешування {#caching}

:::caution{title="Немає вбудованого кешу DNS"}
`core.net.dns` не підтримує внутрішній кеш відповідей. Кожен виклик
`lookup`, `query` або вільних функцій пошуку звертається безпосередньо до сервера імен.

Якщо вашому застосунку потрібне кешування DNS, зберігайте результати у власному кеші
(наприклад, за ключем `(hostname, DnsRecordType)` із терміном придатності за полем
`ttl`, яке повертається в кожному `DnsRecordEntry`).
:::

## DNS-over-HTTPS (DoH) {#dns-over-https-doh}

:::caution{title="Недоступно"}
`core.net.dns` не містить транспорту DNS-over-HTTPS (DoH).
`Resolver` взаємодіє звичайним UDP із резервним TCP (або напряму через TCP
за допомогою `.use_tcp(true)`). Якщо вам потрібен DoH, кодуйте мережеві повідомлення та надсилайте
HTTPS-запити за допомогою [`Http1Client`](/uk/docs/cookbook/http-client) до
обраної кінцевої точки DoH.
:::

## Допоміжні засоби валідації {#validation-helpers}

`core.net.dns` експортує `is_ip_address(&Text) -> Bool` та
`is_valid_domain(&Text) -> Bool`, щоб ви могли уникати DNS-запитів
для літералів IP-адрес або некоректних імен хостів:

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

## Масове розв'язання зі зворотним тиском {#bulk-resolution-with-backpressure}

Щоб одночасно розв'язувати багато імен хостів без перевантаження
сервера імен, обмежуйте конкурентність за допомогою `core.async.semaphore.AsyncSemaphore`
усередині `nursery` та захищайте спільну вихідну мапу через `Mutex`:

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

## Помилки DNS {#dns-errors}

`core.net.dns.DnsError` визначає 13 варіантів:

| Варіант `DnsError` | Значення |
|---|---|
| `NotFound` | Домен не існує (`NXDOMAIN`). |
| `HostNotFound` | Хост не вдалося знайти. |
| `TryAgain` | Тимчасовий збій пошуку; безпечно повторити спробу. |
| `NoRecovery` | Невиправна помилка резолвера. |
| `NoData` | Коректне доменне ім'я, але немає записів запитаного типу. |
| `Timeout` | Відповідь не отримано в межах налаштованого тайм-ауту. |
| `ServerError` | Помилка сервера імен (`SERVFAIL` / `NOTIMP`). |
| `InvalidName` | Синтаксично недійсне доменне ім'я. |
| `InvalidResponse` | Некоректно сформована відповідь DNS (`FORMERR` або помилка декодування). |
| `NetworkError(Text)` | Нижньорівневий збій сокета або мережі. |
| `Truncated` | Відповідь UDP було обрізано (прапорець `TC`), потрібен TCP. |
| `Refused` | Сервер імен відхилив запит (`REFUSED`). |
| `Other(Text)` | Будь-який інший збій DNS з описовим повідомленням. |

## Тестування {#testing}

:::caution{title="Немає вбудованого контексту-імітації"}
`core.net.dns` не постачає `MockResolver`, а `Resolver` є звичайним
значенням, а не контекстом впровадження залежностей (`context`).
:::

Для офлайн-тестування спрямуйте `Resolver` на тестовий сервер імен на loopback:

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
        // Для незв'язаного порту loopback ОС може повернути мережеву
        // помилку замість `Timeout`; обробляйте фактичний варіант помилки.
        Result.Err(err) => print(f"lookup failed: {err}"),
    }
}
```

Вільні функції (`lookup_host`, `lookup_addr`, `resolve` та їхні
аналоги `_async`) читають системну конфігурацію резолвера і не можуть
бути перенаправлені на тестовий сервер імен; використовуйте налаштований `Resolver`, коли
тести не повинні звертатися до публічної мережі.

## Дивіться також {#see-also}

- **[`stdlib/net`](/uk/docs/stdlib/net)** — повний API резолвера та типи
  записів.
- **[TCP-ехосервер](/uk/docs/cookbook/tcp)** — використовує розв'язання
  `ToSocketAddrs`.
- **[HTTP-клієнт](/uk/docs/cookbook/http-client)** — використовує DNS-розв'язання
  під капотом.
- **[Відмовостійкість](/uk/docs/cookbook/resilience)** — повторні спроби та
  патерни запобіжника навколо мережевих викликів.
