---
title: DNS-запросы
description: Разрешение имён хостов — A, AAAA, MX, TXT, SRV, CNAME, PTR — с асинхронными запросами и пользовательскими резолверами.
locale: "ru"
canonicalId: "cookbook/dns"
canonicalSha256: "cbde6aa56a56f1e0"
slug: "/ru/docs/cookbook/dns"
---

# DNS-запросы {#dns-lookup}

Verum поставляется с DNS-клиентом на чистом Verum (RFC 1035 поверх UDP с переходом на TCP),
реализация протокола которого не требует вызова `getaddrinfo` из libc.
Сокетный путь хостового интерпретатора может использовать libc; сгенерированный AOT-транспорт
должен соблюдать [строгую границу целевой платформы](/ru/docs/architecture/no-libc-architecture).
Асинхронные свободные функции участвуют в асинхронной среде выполнения и учитывают
таймауты и структурированную конкурентность.

## Быстрый старт {#quick-start}

Настройте пользовательский `Resolver` на чистом Verum и проверьте типизированное
значение `DnsRecord` автономно без внешних сетевых зависимостей:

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

## Прямое разрешение {#forward-resolution}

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

Вывод:

```text
example.com -> 93.184.216.34
example.com -> 2606:2800:220:1:248:1893:25c8:1946
```

`lookup_host_async(host)` возвращает записи A и AAAA в виде
`List<IpAddr>`. Функции для конкретного семейства адресов синхронны —
функций `lookup_host_v4_async` и `lookup_host_v6_async` нет:

```verum
fn lookup_families(host: &Text) -> Result<(List<Ipv4Addr>, List<Ipv6Addr>), DnsError> {
    let v4 = lookup_host_v4(host)?;
    let v6 = lookup_host_v6(host)?;
    Result.Ok((v4, v6))
}
```

Асинхронный интерфейс `core.net.dns` состоит из трёх свободных функций —
`lookup_host_async`, `lookup_addr_async` и `resolve_async`. Все
остальные функции модуля, включая каждый метод `Resolver`, синхронны.

## Обратное разрешение (PTR) {#reverse-resolution-ptr}

```verum
mount core.net.{IpAddr, Ipv4Addr, lookup_addr_async};

async fn print_ptr() {
    let addr = IpAddr.V4(Ipv4Addr.new(1, 1, 1, 1));
    match lookup_addr_async(&addr).await {
        Result.Ok(name) => print(f"{addr} -> {name}"),
        Result.Err(e)   => eprint(f"dns: {e:?}"),
    }
}
// Вывод: 1.1.1.1 -> one.one.one.one
```

PTR-запросы ограничиваются по частоте большинством публичных резолверов. Повторяйте с
экспоненциальной задержкой, если вам нужно массовое обратное разрешение — см.
[Отказоустойчивость](/ru/docs/cookbook/resilience).

## Разрешение для `connect()` {#resolve-for-connect}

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

`TcpStream.connect_async` обобщён по любой цели `ToSocketAddrs`,
поэтому в большинстве случаев вам не нужно вызывать `resolve_async` напрямую:

```verum
mount core.net.TcpStream;

async fn connect_direct() -> Result<TcpStream, core.io.IoError> {
    // Неявное разрешение DNS + подключение:
    TcpStream.connect_async("example.com:443").await
}
```

Под капотом `ToSocketAddrs` разрешает имя хоста, пробует каждый
полученный адрес по порядку и возвращает первый успешно подключённый сокет.

### Подключение Happy Eyeballs {#happy-eyeballs-connect}

:::caution{title="Недоступно"}
Happy Eyeballs (RFC 8305 — гонка IPv4 и IPv6 с форой для IPv6) не реализован.
Ни `TcpStream.connect_happy_eyeballs_async`, ни `HappyEyeballsOptions`
в `core.net` не существуют.

`TcpStream.connect` и `TcpStream.connect_async` выполняют разрешение через
`ToSocketAddrs` и пробуют возвращённые адреса последовательно:

```verum
mount core.net.TcpStream;

async fn connect_examples() -> Result<(), core.io.IoError> {
    let _sync_stream = TcpStream.connect((&"example.com", 443))?;
    let _async_stream = TcpStream.connect_async((&"example.com", 443)).await?;
    Result.Ok(())
}
```

Поскольку обход последовательный, недоступный адрес тратит весь свой
таймаут подключения до того, как будет предпринята попытка подключиться к
следующему адресу. Если вам нужна параллельная гонка адресов, запустите
попытки подключения к кандидатам явно с помощью `select`.
:::

## Пользовательский резолвер {#custom-resolver}

Используйте `Resolver`, когда вам нужно:

- Задать конкретный набор серверов имён.
- Настроить нестандартный таймаут или бюджет повторных попыток.
- Запрашивать типы записей помимо A и AAAA.

```verum
mount core.net.{Ipv4Addr, Resolver};

fn build_resolver() -> Resolver {
    Resolver.new()
        .nameserver_ip(Ipv4Addr.new(1, 1, 1, 1))   // Cloudflare
        .nameserver_ip(Ipv4Addr.new(8, 8, 8, 8))   // Google
        .timeout_ms(3_000)
        .retries(2)
        .use_tcp(false)          // сначала UDP, переход на TCP при усечении ответа
        .search_domain("corp.internal")
        .ndots(1)
}
```

Интерфейс построителя `Resolver` включает `new`, `system`, `nameserver`,
`nameserver_ip`, `timeout_ms`, `retries`, `search_domain`, `ndots` и
`use_tcp`. Проверка DNSSEC и кэширование на уровне резолвера не
включены.

### Типы записей {#record-types}

Все методы запросов `Resolver` **синхронны**. Ни одна из трёх
асинхронных свободных функций (`lookup_host_async`, `lookup_addr_async`,
`resolve_async`) не принимает `Resolver`. Вызывайте эти методы напрямую
или выносите их из асинхронного исполнителя с помощью `spawn_blocking`:

```verum
mount core.net.{DnsError, IpAddr, Resolver};

fn query_records(resolver: &Resolver, addr: &IpAddr) -> Result<(), DnsError> {
    // A + AAAA вместе
    let _ips: List<IpAddr> = resolver.lookup(&"example.com")?;

    // MX — (priority, exchange)
    let mxs: List<(Int, Text)> = resolver.lookup_mx(&"example.com")?;
    for (priority, exchange) in &mxs {
        print(f"{priority} {exchange}");
    }

    // TXT
    let _txts: List<Text> = resolver.lookup_txt(&"_dmarc.example.com")?;

    // SRV — полное собранное имя службы; возвращает (priority, weight, port, target)
    let _srv: List<(Int, Int, Int, Text)> = resolver.lookup_srv(&"_imap._tcp.example.com")?;

    // NS
    let _ns: List<Text> = resolver.lookup_ns(&"example.com")?;

    // PTR — обратный запрос
    let _name: Text = resolver.lookup_ptr(addr)?;
    Result.Ok(())
}
```

Для CNAME и SOA нет отдельных удобных методов; запрашивайте их через
общий метод `query`.

### Произвольный тип запроса {#arbitrary-query-type}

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

`DnsRecordType` имеет десять вариантов: `A`, `AAAA`, `CNAME`, `MX`, `TXT`,
`NS`, `PTR`, `SRV`, `SOA` и `ANY`. Каждый `DnsRecordEntry` связывает
`record: DnsRecord` с его временем жизни `ttl: Int` в секундах.

## Кэширование {#caching}

:::caution{title="Встроенного DNS-кэша нет"}
`core.net.dns` не поддерживает внутренний кэш ответов. Каждый вызов
`lookup`, `query` или свободных функций разрешения обращается к серверу
имён напрямую.

Если вашему приложению требуется кэширование DNS, сохраняйте результаты
в собственном кэше (например, с ключом `(hostname, DnsRecordType)` и
истечением срока действия по полю `ttl`, возвращаемому в каждом
`DnsRecordEntry`).
:::

## DNS-over-HTTPS (DoH) {#dns-over-https-doh}

:::caution{title="Недоступно"}
`core.net.dns` не включает транспорт DNS-over-HTTPS (DoH).
`Resolver` взаимодействует по обычному UDP с переходом на TCP (или
напрямую по TCP через `.use_tcp(true)`). Если вам требуется DoH,
кодируйте сетевые сообщения и отправляйте HTTPS-запросы с помощью
[`Http1Client`](/ru/docs/cookbook/http-client) к выбранной конечной точке DoH.
:::

## Вспомогательные функции валидации {#validation-helpers}

`core.net.dns` экспортирует `is_ip_address(&Text) -> Bool` и
`is_valid_domain(&Text) -> Bool`, чтобы вы могли не отправлять DNS-запросы
для IP-литералов или некорректных имён хостов:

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

## Массовое разрешение с противодавлением {#bulk-resolution-with-backpressure}

Чтобы разрешать множество имён хостов конкурентно, не перегружая сервер
имён, ограничьте конкурентность с помощью
`core.async.semaphore.AsyncSemaphore` внутри `nursery` и защитите общую
карту результатов с помощью `Mutex`:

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

## Ошибки DNS {#dns-errors}

`core.net.dns.DnsError` определяет 13 вариантов:

| Вариант `DnsError` | Значение |
|---|---|
| `NotFound` | Домен не существует (`NXDOMAIN`). |
| `HostNotFound` | Хост не найден. |
| `TryAgain` | Временный сбой разрешения; запрос можно безопасно повторить. |
| `NoRecovery` | Невосстановимая ошибка резолвера. |
| `NoData` | Допустимое доменное имя, но записей запрошенного типа нет. |
| `Timeout` | Ответ не получен в пределах настроенного таймаута. |
| `ServerError` | Ошибка сервера имён (`SERVFAIL` / `NOTIMP`). |
| `InvalidName` | Синтаксически некорректное доменное имя. |
| `InvalidResponse` | Некорректный DNS-ответ (`FORMERR` или сбой декодирования). |
| `NetworkError(Text)` | Сбой нижележащего сокета или сети. |
| `Truncated` | UDP-ответ был усечён (флаг `TC`) и требует перехода на TCP. |
| `Refused` | Сервер имён отклонил запрос (`REFUSED`). |
| `Other(Text)` | Любой другой сбой DNS с описательным сообщением. |

## Тестирование {#testing}

:::caution{title="Нет встроенного mock-контекста"}
`core.net.dns` не поставляет `MockResolver`, а `Resolver` является
обычным значением, а не `context` для внедрения зависимостей.
:::

Направьте `Resolver` на тестовый сервер имён на loopback для автономного
тестирования:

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
        // При обращении к несвязанному порту loopback ОС может вернуть
        // сетевую ошибку, а не `Timeout`; обрабатывайте фактический вариант ошибки.
        Result.Err(err) => print(f"lookup failed: {err}"),
    }
}
```

Свободные функции (`lookup_host`, `lookup_addr`, `resolve` и их
асинхронные аналоги `_async`) читают системную конфигурацию резолвера и
не могут быть перенаправлены на тестовый сервер имён; используйте
настроенный `Resolver`, когда тесты не должны обращаться к публичной сети.

## См. также {#see-also}

- **[`stdlib/net`](/ru/docs/stdlib/net)** — полный API резолвера и типы
  записей.
- **[TCP эхо-сервер](/ru/docs/cookbook/tcp)** — использует разрешение
  `ToSocketAddrs`.
- **[HTTP-клиент](/ru/docs/cookbook/http-client)** — использует разрешение
  DNS под капотом.
- **[Отказоустойчивость](/ru/docs/cookbook/resilience)** — паттерны
  повторов и автоматических выключателей вокруг сетевых вызовов.
