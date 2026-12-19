---
title: DNS-запросы
description: Разрешение имён хостов — A, AAAA, MX, TXT, SRV, CNAME, PTR — с кэшированием и пользовательскими резолверами.
locale: "ru"
canonicalId: "cookbook/dns"
canonicalSha256: "e794260b973e16bd"
slug: "/ru/docs/cookbook/dns"
---

# DNS-запросы {#dns-lookup}

Verum поставляется с DNS-клиентом на чистом Verum (RFC 1035 поверх UDP с переходом на TCP),
реализация протокола которого не требует вызова `getaddrinfo` из libc.
Сокетный путь хостового интерпретатора может использовать libc; сгенерированный AOT-транспорт
должен соблюдать [строгую границу целевой платформы](/ru/docs/architecture/no-libc-architecture).
Клиент интегрирован в асинхронную среду выполнения и учитывает отмену,
таймауты и структурированную конкурентность.

## Прямое разрешение {#forward-resolution}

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

Вывод:

```
example.com -> 93.184.216.34
example.com -> 2606:2800:220:1:248:1893:25c8:1946
```

`lookup_host_async(host)` возвращает **все** записи A и AAAA в виде
`List<IpAddr>`. Варианты для конкретного семейства адресов СИНХРОННЫ — функций
`lookup_host_v4_async` / `lookup_host_v6_async` нет:

```verum
lookup_host_v4(host)      // Result<List<Ipv4Addr>, DnsError>
lookup_host_v6(host)      // Result<List<Ipv6Addr>, DnsError>
```

Весь асинхронный интерфейс `core.net.dns` состоит из трёх свободных функций —
`lookup_host_async`, `lookup_addr_async`, `resolve_async`. Всё остальное,
включая каждый метод `Resolver`, синхронно.

## Обратное разрешение (PTR) {#reverse-resolution-ptr}

```verum
let addr = IpAddress.V4(Ipv4Addr.new(1, 1, 1, 1));
match lookup_addr_async(&addr).await {
    Result.Ok(name) => print(f"{addr} -> {name}"),
    Result.Err(e)   => eprint(f"dns: {e:?}"),
}
// Вывод: 1.1.1.1 -> one.one.one.one
```

PTR-запросы ограничиваются по частоте большинством публичных резолверов. Повторяйте с
экспоненциальной задержкой, если вам нужно массовое обратное разрешение — см.
[Отказоустойчивость](/ru/docs/cookbook/resilience).

## Разрешение для `connect()` {#resolve-for-connect}

```verum
let addrs: List<SocketAddr> =
    resolve_async("example.com", 443).await?;

let stream = TcpStream.connect_addr_async(&addrs[0]).await?;
```

`TcpStream.connect_async` уже обобщён по любому типу,
реализующему `ToSocketAddrs`, поэтому в большинстве случаев вам не нужно вызывать
`resolve_async` напрямую:

```verum
// Неявный DNS + connect:
let stream = TcpStream.connect_async("example.com:443").await?;
```

Под капотом `ToSocketAddrs` разрешает имя, пробует каждый полученный
адрес по порядку (по умолчанию сначала IPv6) и возвращает первый
успешно подключённый сокет.

### Подключение Happy Eyeballs {#happy-eyeballs-connect}

:::caution{title="Не реализовано"}
Happy Eyeballs (RFC 8305 — гонка IPv4 и IPv6 с форой для v6)
**не реализован**. Ни `TcpStream.connect_happy_eyeballs_async`, ни `HappyEyeballsOptions`
в `core/` не существуют.

Текущая реализация перебирает разрешённые адреса **по порядку**, начиная с IPv6,
и возвращает первый сокет, которому удалось подключиться:

```verum
// Синхронный и асинхронный варианты; оба разрешают имя через `ToSocketAddrs`
// и обходят список адресов последовательно.
let stream = TcpStream.connect(("example.com", 443))?;
let stream = TcpStream.connect_async(("example.com", 443)).await?;
```

Практическое отличие проявляется при сбое: последовательный обход тратит
полный таймаут подключения на недоступный IPv6-адрес, прежде чем попробовать
IPv4 — именно эту задержку и призван устранять Happy Eyeballs. Если вам
нужна гонка уже сейчас, запустите два подключения под `select` самостоятельно.
:::

## Пользовательский резолвер {#custom-resolver}

Используйте `Resolver`, когда вам нужно:

- Задать конкретный набор серверов имён.
- Настроить нестандартный таймаут или число повторов.
- Использовать отдельный кэш от остальной части процесса.
- Запрашивать типы записей помимо A/AAAA.

```verum
let resolver = Resolver.new()
    .nameserver_ip(Ipv4Addr.new(1, 1, 1, 1))   // Cloudflare
    .nameserver_ip(Ipv4Addr.new(8, 8, 8, 8))   // Google
    .timeout_ms(3_000)
    .retries(2)
    .use_tcp(false)          // сначала UDP, переход на TCP при усечении ответа
    .search_domain("corp.internal")
    .ndots(1);
```

Полный набор методов построителя: `new`, `system`, `nameserver`, `nameserver_ip`,
`timeout_ms`, `retries`, `search_domain`, `ndots`, `use_tcp` — это
весь список. Проверки DNSSEC и кэша на уровне резолвера нет.

### Типы записей {#record-types}

**Методы запросов `Resolver` СИНХРОННЫ.** Весь асинхронный
интерфейс модуля — это три свободные функции: `lookup_host_async`,
`lookup_addr_async`, `resolve_async`, и ни одна из них не принимает
`Resolver`. Вызывайте методы ниже напрямую или выносите вызов за пределы
исполнителя самостоятельно.

```verum
// A + AAAA вместе — отдельных lookup_a / lookup_aaaa нет
let ips = resolver.lookup("example.com")?;              // List<IpAddr>

// MX — приоритет в паре с именем почтового хоста
let mxs = resolver.lookup_mx("example.com")?;           // List<(Int, Text)>
for (priority, exchange) in &mxs { print(f"{priority} {exchange}"); }

// TXT
let txts = resolver.lookup_txt("_dmarc.example.com")?;  // List<Text>

// SRV — ОДНО имя, уже собранное целиком; не (service, proto, domain)
let srv = resolver.lookup_srv("_imap._tcp.example.com")?;
// List<(Int, Int, Int, Text)> — priority, weight, port, target

// NS
let ns = resolver.lookup_ns("example.com")?;            // List<Text>

// PTR — обратный запрос
let name = resolver.lookup_ptr(&addr)?;                 // Text
```

У CNAME и SOA нет отдельных методов. Обращайтесь к ним через `query` —
обобщённую форму запроса:

### Произвольный тип запроса {#arbitrary-query-type}

```verum
let entries = resolver.query("example.com", DnsRecordType.A)?;
// List<DnsRecordEntry> — каждый элемент: { record: DnsRecord, ttl: Int }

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

`DnsRecordType` — это `A | AAAA | CNAME | MX | TXT | NS | PTR | SRV | SOA |
ANY`. Обратите внимание, что рядом с записью передаётся TTL — элемент списка представляет собой пару,
а не одну только запись.

## Кэширование {#caching}

:::danger{title="Кэша нет"}

`grep -ci cache core/net/dns.vr` → **0**. Каждый
запрос отправляется к серверу имён.

Ранее в этом разделе описывались `cache_clear()`,
`cache_invalidate(host)`, `cache_stats()` с полем `hit_rate`, метод построителя
`Resolver.new().cache_capacity(0)` для детерминированных тестов и
цифра «~50 нс (поиск в хэш-таблице)» для попадания в кэш. Ни одного из этих
имён не существует, поэтому ничего из этого не измерялось — оценка производительности,
привязанная к отсутствующему механизму, является самым верным признаком того, что страница
разошлась со своей библиотекой.

Если вам нужно кэширование, храните результаты самостоятельно: `lookup` возвращает
`List<IpAddr>`, а `query` возвращает `List<DnsRecordEntry>`, чьё поле `ttl`
служит значением, по которому кэш отсчитывает срок действия.

:::

## DNS-over-HTTPS (DoH) {#dns-over-https-doh}

:::caution{title="Не реализовано"}
`DnsTransport` и `with_transport` не существуют, и в файле вообще нет
поддержки HTTPS:

```
grep -rlE 'DnsTransport|with_transport' core/ --include='*.vr' | wc -l  # 0
grep -cEi 'doh|dns-query|https' core/net/dns.vr                         # 0
```

`Resolver` реален (`grep -n 'type Resolver' core/net/dns.vr`); его
построитель содержит `nameserver`, `nameserver_ip`,
`timeout_ms`, `retries`, `search_domain`, `ndots` и `use_tcp` — обычный
UDP с переходом на TCP. Ниже показана предполагаемая форма DoH-транспорта.
:::

Транспорт DoH выглядел бы так, как показано ниже. Этот код нельзя вызвать:
ни `DnsTransport`, ни `with_transport` не существуют, а стоявшее под ним прежде
утверждение — что DoH переиспользует пул HTTPS процесса
для аутентификации на уровне соединения — описывало механизм,
за которым не было никакого кода.

```verum
// ТОЛЬКО СХЕМА — не компилируется. Здесь ничего не объявлено.
let resolver = Resolver.new()
    .with_transport(DnsTransport.Https {
        endpoint: url#"https://cloudflare-dns.com/dns-query",
        ech: true,                       // Encrypted Client Hello
    });
```

То, что `Resolver` действительно предоставляет — это обычный UDP с переходом на TCP:
`.nameserver(&addr)`, `.nameserver_ip(ip)`, `.timeout_ms(ms)`,
`.retries(n)`, `.search_domain(d)`, `.ndots(n)`, `.use_tcp(bool)`.

## Вспомогательные функции валидации {#validation-helpers}

Избегайте отправки DNS-запроса для строки, которая уже является IP-литералом
или заведомо некорректным именем:

```verum
fn should_resolve(input: &Text) -> Bool {
    !is_ip_address(input) &&
    is_valid_domain(input) &&
    input.len() <= 253                     // макс. длина FQDN
}

if should_resolve(host) {
    lookup_host_async(host).await
} else if is_ip_address(host) {
    Result.Ok([parse_ip(host)?])    // уже является IP-адресом
} else {
    Result.Err(DnsError.InvalidName)
}
```

## Массовое разрешение с противодавлением {#bulk-resolution-with-backpressure}

Разрешаете тысячи имён хостов? Ограничьте конкурентность с помощью
`Semaphore` и `nursery`:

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

## Ошибки DNS {#dns-errors}

| Вариант `DnsError`      | Значение                                      |
|-------------------------|-----------------------------------------------|
| `NoRecords`             | Запрос выполнен успешно, но записей не найдено. |
| `NxDomain`              | Сервер имён сообщает, что домен не существует. |
| `ServFail`              | Временный сбой сервера имён. Повторите запрос. |
| `Refused`               | Сервер имён отказался отвечать (политика).    |
| `Timeout`               | Нет ответа в пределах заданного таймаута.     |
| `InvalidName`           | Синтаксически некорректное имя хоста.         |
| `InvalidResponse`       | Некорректный формат ответа от сервера.        |
| `DnssecValidationFailed`| Включён DNSSEC, и проверка подписи не прошла. |
| `Transport(e)`          | Ошибка нижележащего ввода-вывода.             |

## Тестирование {#testing}

:::caution{title="Не реализовано"}
`MockResolver` не существует — ноль объявлений в `core/` — и
`Resolver` не является контекстом, поэтому конструкция `provide Resolver = mock in { … }`,
которую ранее показывал этот раздел, также не могла быть написана. Обе
половины примера упоминали механизмы, за которыми не было кода.
:::

`Resolver` — это значение, поэтому тест направляет его на подконтрольный сервер имён,
вместо того чтобы подменять тип:

```verum
// Резолвер, направленный на тестовый сервер имён на loopback. `retries`
// и `timeout_ms` не дают тесту зависнуть, когда тестовый сервер выключен.
let resolver = Resolver.new()
    .nameserver_ip(Ipv4Addr.new(127, 0, 0, 1))
    .timeout_ms(200)
    .retries(0)
    .use_tcp(false);

match resolver.lookup(&"example.com") {
    Result.Ok(ips)  => assert(ips.len() > 0),
    // При запуске против loopback без слушающего сокета ошибка — НЕ `Timeout`
    // (проверено). Сопоставляйте именно с тем вариантом, который ожидаете,
    // а не предполагайте, что мёртвый порт вернёт таймаут.
    Result.Err(err) => print(f"lookup failed: {err}"),
}
```

Свободные функции (`lookup_host`, `lookup_addr`, `resolve`) читают
системную конфигурацию и не могут быть перенаправлены, поэтому тест, который
не должен обращаться к сети, использует `Resolver` и его методы.

## См. также {#see-also}

- **[`stdlib/net`](/ru/docs/stdlib/net)** — полный API резолвера и типы
  записей.
- **[TCP эхо-сервер](/ru/docs/cookbook/tcp)** — использует разрешение
  `ToSocketAddrs`.
- **[HTTP-клиент](/ru/docs/cookbook/http-client)** — использует DNS
  под капотом.
- **[Отказоустойчивость](/ru/docs/cookbook/resilience)** — повторы и
  автоматические выключатели вокруг вызовов DNS.
