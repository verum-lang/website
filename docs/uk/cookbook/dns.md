---
title: "DNS-пошук"
description: "Розв'язання імен хостів — A, AAAA, MX, TXT, SRV, CNAME, PTR — із кешуванням і власними резолверами."
locale: "uk"
canonicalId: "cookbook/dns"
canonicalSha256: "e794260b973e16bd"
slug: "/uk/docs/cookbook/dns"
---

# DNS-пошук {#dns-lookup}

Verum постачає клієнт DNS, написаний повністю на Verum (RFC 1035 поверх
UDP + резервний TCP), протокольна реалізація якого не потребує
`getaddrinfo` із libc. Нижній шлях сокетів інтерпретатора хоста може
використовувати libc; згенерований AOT-транспорт повинен дотримуватися
[суворої межі цільової платформи](/uk/docs/architecture/no-libc-architecture).
Клієнт інтегрований в асинхронне середовище виконання та поважає скасування,
тайм-аути й структуровану конкурентність.

## Пряме розв'язання {#forward-resolution}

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

Вивід:

```
example.com -> 93.184.216.34
example.com -> 2606:2800:220:1:248:1893:25c8:1946
```

`lookup_host_async(host)` повертає **усі** записи A + AAAA у вигляді
`List<IpAddr>`. Варіанти для конкретних сімейств адрес є СИНХРОННИМИ —
`lookup_host_v4_async` / `lookup_host_v6_async` не існують:

```verum
lookup_host_v4(host)      // Result<List<Ipv4Addr>, DnsError>
lookup_host_v6(host)      // Result<List<Ipv6Addr>, DnsError>
```

Уся асинхронна поверхня `core.net.dns` складається з трьох вільних
функцій — `lookup_host_async`, `lookup_addr_async`, `resolve_async`.
Усе інше, включно з кожним методом `Resolver`, є синхронним.

## Зворотне розв'язання (PTR) {#reverse-resolution-ptr}

```verum
let addr = IpAddress.V4(Ipv4Addr.new(1, 1, 1, 1));
match lookup_addr_async(&addr).await {
    Result.Ok(name) => print(f"{addr} -> {name}"),
    Result.Err(e)   => eprint(f"dns: {e:?}"),
}
// Вивід: 1.1.1.1 -> one.one.one.one
```

Більшість публічних резолверів обмежують частоту PTR-запитів. Якщо потрібне
масове зворотне розв'язання, використовуйте повторні спроби з
експоненційною затримкою — дивіться [Відмовостійкість](/uk/docs/cookbook/resilience).

## Розв'язання для `connect()` {#resolve-for-connect}

```verum
let addrs: List<SocketAddr> =
    resolve_async("example.com", 443).await?;

let stream = TcpStream.connect_addr_async(&addrs[0]).await?;
```

`TcpStream.connect_async` уже узагальнений над усім, що реалізує
`ToSocketAddrs`, тому в більшості коду ви ніколи не викликаєте
`resolve_async` напряму:

```verum
// Неявний DNS + підключення:
let stream = TcpStream.connect_async("example.com:443").await?;
```

За лаштунками `ToSocketAddrs` розв'язує ім'я, по черзі пробує кожну
отриману адресу (типово спершу IPv6) і повертає перший успішний сокет.

### Підключення Happy Eyeballs {#happy-eyeballs-connect}

:::caution{title="Ще не реалізовано"}
Happy Eyeballs (RFC 8305 — перегони IPv4 та IPv6 із форою для v6)
**не реалізовано**. У `core/` немає ані
`TcpStream.connect_happy_eyeballs_async`, ані `HappyEyeballsOptions`.

Те, що постачається сьогодні, пробує розв'язані адреси **по черзі**,
спершу IPv6, і повертає перший сокет, який підключився:

```verum
// І синхронний, і асинхронний варіанти розв'язують через `ToSocketAddrs`
// і проходять список адрес послідовно.
let stream = TcpStream.connect(("example.com", 443))?;
let stream = TcpStream.connect_async(("example.com", 443)).await?;
```

Практична різниця проявляється у разі збою: послідовний обхід сплачує
повний тайм-аут підключення на недосяжній IPv6-адресі, перш ніж спробувати
IPv4 — саме цю затримку й покликаний усувати Happy Eyeballs. Якщо така
поведінка перегонів потрібна вже зараз, запустіть два підключення під
`select` самостійно.
:::

## Власний резолвер {#custom-resolver}

Використовуйте `Resolver`, коли вам потрібно:

- Конкретний набір серверів імен.
- Нестандартний тайм-аут або бюджет повторних спроб.
- Окремий кеш від решти вашого процесу.
- Типи записів, окрім A/AAAA.

```verum
let resolver = Resolver.new()
    .nameserver_ip(Ipv4Addr.new(1, 1, 1, 1))   // Cloudflare
    .nameserver_ip(Ipv4Addr.new(8, 8, 8, 8))   // Google
    .timeout_ms(3_000)
    .retries(2)
    .use_tcp(false)          // UDP спершу, резервний TCP при обрізанні відповіді
    .search_domain("corp.internal")
    .ndots(1);
```

Повний будівник (builder) містить `new`, `system`, `nameserver`,
`nameserver_ip`, `timeout_ms`, `retries`, `search_domain`, `ndots`,
`use_tcp` — і це все. Перевірки DNSSEC та окремого кешу для резолвера
немає.

### Типи записів {#record-types}

**Методи запитів `Resolver` є СИНХРОННИМИ.** Уся асинхронна поверхня
модуля — це три вільні функції `lookup_host_async`, `lookup_addr_async`,
`resolve_async`, і жодна з них не приймає `Resolver`. Викликайте наведені
нижче методи безпосередньо або самостійно виносьте виклик за межі
виконавця.

```verum
// A + AAAA разом — окремих lookup_a / lookup_aaaa немає
let ips = resolver.lookup("example.com")?;              // List<IpAddr>

// MX — пріоритет у парі з хостом обміну (exchange)
let mxs = resolver.lookup_mx("example.com")?;           // List<(Int, Text)>
for (priority, exchange) in &mxs { print(f"{priority} {exchange}"); }

// TXT
let txts = resolver.lookup_txt("_dmarc.example.com")?;  // List<Text>

// SRV — ОДНЕ ім'я, вже зібране; не (service, proto, domain)
let srv = resolver.lookup_srv("_imap._tcp.example.com")?;
// List<(Int, Int, Int, Text)> — пріоритет, вага, порт, ціль

// NS
let ns = resolver.lookup_ns("example.com")?;            // List<Text>

// PTR — зворотне
let name = resolver.lookup_ptr(&addr)?;                 // Text
```

CNAME та SOA не мають окремого методу. Отримуйте їх через `query`,
що є загальною формою:

### Довільний тип запиту {#arbitrary-query-type}

```verum
let entries = resolver.query("example.com", DnsRecordType.A)?;
// List<DnsRecordEntry> — кожен запис має вигляд { record: DnsRecord, ttl: Int }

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

`DnsRecordType` — це `A | AAAA | CNAME | MX | TXT | NS | PTR | SRV | SOA |
ANY`. Зверніть увагу, що поруч із записом передається TTL — елементом є
саме пара, а не сам запис.

## Кешування {#caching}

:::danger{title="Кешу немає"}

`grep -ci cache core/net/dns.vr` → **0**. Кожен запит іде на сервер імен.

Раніше цей розділ описував `cache_clear()`, `cache_invalidate(host)`,
`cache_stats()` з `hit_rate`, будівник `Resolver.new().cache_capacity(0)`
для детермінованих тестів і показник «~50 нс (пошук у геш-мапі)» для
влучання в кеш. Жодне з цих імен не існує, тож нічого з цього не
вимірювалося — показник продуктивності, прикріплений до відсутнього
механізму, є найвиразнішою ознакою того, що сторінка розійшлася з
бібліотекою.

Якщо вам потрібне кешування, зберігайте результати самостійно: `lookup`
повертає `List<IpAddr>`, а `query` повертає `List<DnsRecordEntry>`, чиє
поле `ttl` є тим значенням, на яке кеш має орієнтувати термін придатності.

:::

## DNS-over-HTTPS (DoH) {#dns-over-https-doh}

:::caution{title="Ще не реалізовано"}
`DnsTransport` та `with_transport` не існують, і файл узагалі не містить
HTTPS-частини:

```
grep -rlE 'DnsTransport|with_transport' core/ --include='*.vr' | wc -l  # 0
grep -cEi 'doh|dns-query|https' core/net/dns.vr                         # 0
```

`Resolver` справді існує (`grep -n 'type Resolver' core/net/dns.vr`); його
будівник має методи `nameserver`, `nameserver_ip`, `timeout_ms`,
`retries`, `search_domain`, `ndots` та `use_tcp` — звичайний UDP із
резервним TCP. Нижче наведено вигляд, який міг би мати DoH-транспорт.
:::

DoH-транспорт міг би виглядати так, як показано нижче. Цей код не можна
викликати: не існує ні `DnsTransport`, ні `with_transport`, а речення, що
стояло під ним раніше — нібито DoH повторно використовує пул HTTPS процесу
для автентифікації на рівні з'єднання — було твердженням про механізм без
жодного коду за ним.

```verum
// ЛИШЕ ЕСКІЗ ФОРМИ — не компілюється. Тут нічого не оголошено.
let resolver = Resolver.new()
    .with_transport(DnsTransport.Https {
        endpoint: url#"https://cloudflare-dns.com/dns-query",
        ech: true,                       // Encrypted Client Hello
    });
```

Що `Resolver` справді пропонує — це звичайний UDP із резервним TCP:
`.nameserver(&addr)`, `.nameserver_ip(ip)`, `.timeout_ms(ms)`,
`.retries(n)`, `.search_domain(d)`, `.ndots(n)`, `.use_tcp(bool)`.

## Допоміжні засоби валідації {#validation-helpers}

Уникайте надсилання DNS-запиту для того, що вже є літералом IP-адреси або
завідомо недійсним іменем:

```verum
fn should_resolve(input: &Text) -> Bool {
    !is_ip_address(input) &&
    is_valid_domain(input) &&
    input.len() <= 253                     // максимальна довжина FQDN
}

if should_resolve(host) {
    lookup_host_async(host).await
} else if is_ip_address(host) {
    Result.Ok([parse_ip(host)?])    // уже IP-адреса
} else {
    Result.Err(DnsError.InvalidName)
}
```

## Масове розв'язання зі зворотним тиском {#bulk-resolution-with-backpressure}

Розв'язуєте тисячі імен хостів? Обмежуйте конкурентність за допомогою
`Semaphore` та `nursery`:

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

## Помилки DNS {#dns-errors}

| Варіант `DnsError`      | Значення                                             |
|-------------------------|------------------------------------------------------|
| `NoRecords`             | Запит виконався успішно, але не повернув жодного запису. |
| `NxDomain`              | Сервер імен повідомляє, що домен не існує.           |
| `ServFail`              | Тимчасовий збій сервера імен. Повторіть спробу.      |
| `Refused`               | Сервер імен відмовився відповідати (політика).       |
| `Timeout`               | Немає відповіді в межах налаштованого тайм-ауту.     |
| `InvalidName`           | Синтаксично недійсне ім'я хоста.                     |
| `InvalidResponse`       | Некоректно сформована відповідь від сервера.         |
| `DnssecValidationFailed`| DNSSEC увімкнено, і перевірка не пройдена.           |
| `Transport(e)`          | Нижньорівнева помилка вводу-виводу.                  |

## Тестування {#testing}

:::caution{title="Ще не реалізовано"}
`MockResolver` не існує — нуль оголошень у `core/` — і `Resolver` не є
контекстом, тому конструкція `provide Resolver = mock in { … }`, яку раніше
показував цей розділ, також не могла бути написана. Обидві половини
прикладу називали механізми, за якими не стояло жодного коду.
:::

`Resolver` є значенням, тому тест спрямовує його на контрольований сервіс
імен, а не підміняє тип:

```verum
// Резолвер, спрямований на тестовий сервер імен на loopback. `retries`
// та `timeout_ms` не дають тесту зависнути, коли тестовий сервер вимкнений.
let resolver = Resolver.new()
    .nameserver_ip(Ipv4Addr.new(127, 0, 0, 1))
    .timeout_ms(200)
    .retries(0)
    .use_tcp(false);

match resolver.lookup(&"example.com") {
    Result.Ok(ips)  => assert(ips.len() > 0),
    // Запустіть проти loopback, де ніхто не слухає, і помилка буде
    // НЕ `Timeout` — перевірено вимірюванням. Зіставляйте той варіант, який
    // справді очікуєте, замість припущення, що мертвий порт дає тайм-аут.
    Result.Err(err) => print(f"lookup failed: {err}"),
}
```

Вільні функції (`lookup_host`, `lookup_addr`, `resolve`) читають системну
конфігурацію і не можуть бути перенаправлені будь-куди, тож тест, який не
повинен торкатися мережі, використовує `Resolver` і його методи.

## Дивіться також {#see-also}

- **[`stdlib/net`](/uk/docs/stdlib/net)** — повний API резолвера та типи
  записів.
- **[TCP-ехосервер](/uk/docs/cookbook/tcp)** — використовує розв'язання
  `ToSocketAddrs`.
- **[HTTP-клієнт](/uk/docs/cookbook/http-client)** — який під капотом
  використовує DNS.
- **[Відмовостійкість](/uk/docs/cookbook/resilience)** — повторні спроби /
  запобіжник навколо викликів DNS.
