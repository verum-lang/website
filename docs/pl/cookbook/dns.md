---
title: "Wyszukiwanie DNS"
description: "Rozwiązywanie nazw hostów — A, AAAA, MX, TXT, SRV, CNAME, PTR — z asynchronicznym wyszukiwaniem i własnymi resolverami."
locale: "pl"
canonicalId: "cookbook/dns"
canonicalSha256: "cbde6aa56a56f1e0"
slug: "/pl/docs/cookbook/dns"
---

# Wyszukiwanie DNS {#dns-lookup}

Verum dostarcza klienta DNS napisanego w czystym Verum (RFC 1035 przez UDP z awaryjnym przełączeniem na TCP), którego implementacja protokołu nie wymaga `getaddrinfo` z libc. Warstwa gniazd interpretera hosta może używać libc; generowany transport AOT musi przestrzegać [ścisłej granicy celu](/pl/docs/architecture/no-libc-architecture). Asynchroniczne wolne funkcje uczestniczą w środowisku uruchomieniowym async i respektują limity czasu oraz współbieżność strukturalną.

## Szybki start {#quick-start}

Skonfiguruj własny `Resolver` napisany w czystym Verum i sprawdź typowaną
wartość `DnsRecord` w trybie offline bez zewnętrznych zależności sieciowych:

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

## Rozwiązywanie w przód {#forward-resolution}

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

Wynik:

```text
example.com -> 93.184.216.34
example.com -> 2606:2800:220:1:248:1893:25c8:1946
```

`lookup_host_async(host)` zwraca zarówno rekordy A, jak i AAAA jako `List<IpAddr>`. Funkcje dla konkretnych rodzin adresów są synchroniczne — nie ma `lookup_host_v4_async` ani `lookup_host_v6_async`:

```verum
fn lookup_families(host: &Text) -> Result<(List<Ipv4Addr>, List<Ipv6Addr>), DnsError> {
    let v4 = lookup_host_v4(host)?;
    let v6 = lookup_host_v6(host)?;
    Result.Ok((v4, v6))
}
```

Asynchroniczna powierzchnia `core.net.dns` składa się z trzech wolnych funkcji — `lookup_host_async`, `lookup_addr_async` oraz `resolve_async`. Każda inna funkcja w tym module, w tym każda metoda `Resolver`, jest synchroniczna.

## Rozwiązywanie odwrotne (PTR) {#reverse-resolution-ptr}

```verum
mount core.net.{IpAddr, Ipv4Addr, lookup_addr_async};

async fn print_ptr() {
    let addr = IpAddr.V4(Ipv4Addr.new(1, 1, 1, 1));
    match lookup_addr_async(&addr).await {
        Result.Ok(name) => print(f"{addr} -> {name}"),
        Result.Err(e)   => eprint(f"dns: {e:?}"),
    }
}
// Wynik: 1.1.1.1 -> one.one.one.one
```

Zapytania PTR są ograniczane przez limity szybkości większości publicznych resolverów. W razie potrzeby masowego rozwiązywania odwrotnego ponawiaj z wykładniczym wycofywaniem — zobacz [Odporność](/pl/docs/cookbook/resilience).

## Rozwiązywanie dla `connect()` {#resolve-for-connect}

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

`TcpStream.connect_async` jest generyczne względem dowolnego celu `ToSocketAddrs`, więc w większości kodu nie musisz wywoływać `resolve_async` bezpośrednio:

```verum
mount core.net.TcpStream;

async fn connect_direct() -> Result<TcpStream, core.io.IoError> {
    // Niejawne rozwiązywanie DNS + połączenie:
    TcpStream.connect_async("example.com:443").await
}
```

Pod spodem `ToSocketAddrs` rozwiązuje nazwę hosta, próbuje po kolei każdego z uzyskanych adresów i zwraca pierwsze udane gniazdo.

### Łączenie happy-eyeballs {#happy-eyeballs-connect}

:::caution{title="Niedostępne"}
Algorytm happy-eyeballs (RFC 8305 — wyścig IPv4 i IPv6 z wyprzedzeniem dla IPv6) nie jest zaimplementowany. W `core.net` nie istnieją ani `TcpStream.connect_happy_eyeballs_async`, ani `HappyEyeballsOptions`.

`TcpStream.connect` oraz `TcpStream.connect_async` rozwiązują adres przez `ToSocketAddrs` i próbują zwróconych adresów sekwencyjnie:

```verum
mount core.net.TcpStream;

async fn connect_examples() -> Result<(), core.io.IoError> {
    let _sync_stream = TcpStream.connect((&"example.com", 443))?;
    let _async_stream = TcpStream.connect_async((&"example.com", 443)).await?;
    Result.Ok(())
}
```

Ponieważ przechodzenie odbywa się sekwencyjnie, nieosiągalny adres zużywa cały swój limit czasu połączenia przed próbą kolejnego adresu. Jeśli potrzebujesz równoległego wyścigu adresów, ścigaj kandydujące połączenia jawnie za pomocą `select`.
:::

## Własny resolver {#custom-resolver}

Użyj `Resolver`, gdy potrzebujesz:

- Określonego zestawu serwerów nazw.
- Innego niż domyślny limitu czasu lub budżetu ponowień.
- Typów rekordów innych niż A i AAAA.

```verum
mount core.net.{Ipv4Addr, Resolver};

fn build_resolver() -> Resolver {
    Resolver.new()
        .nameserver_ip(Ipv4Addr.new(1, 1, 1, 1))   // Cloudflare
        .nameserver_ip(Ipv4Addr.new(8, 8, 8, 8))   // Google
        .timeout_ms(3_000)
        .retries(2)
        .use_tcp(false)          // najpierw UDP, przejście na TCP przy obcięciu
        .search_domain("corp.internal")
        .ndots(1)
}
```

Powierzchnia budowniczego na `Resolver` obejmuje `new`, `system`, `nameserver`, `nameserver_ip`, `timeout_ms`, `retries`, `search_domain`, `ndots` oraz `use_tcp`. Walidacja DNSSEC oraz pamięć podręczna na poziomie resolvera nie są zawarte.

### Typy rekordów {#record-types}

Wszystkie metody zapytań w `Resolver` są **synchroniczne**. Żadna z trzech asynchronicznych wolnych funkcji (`lookup_host_async`, `lookup_addr_async`, `resolve_async`) nie przyjmuje `Resolver`. Wywołuj te metody bezpośrednio albo zrzucaj je z egzekutora asynchronicznego za pomocą `spawn_blocking`:

```verum
mount core.net.{DnsError, IpAddr, Resolver};

fn query_records(resolver: &Resolver, addr: &IpAddr) -> Result<(), DnsError> {
    // A + AAAA razem
    let _ips: List<IpAddr> = resolver.lookup(&"example.com")?;

    // MX — (priorytet, serwer poczty)
    let mxs: List<(Int, Text)> = resolver.lookup_mx(&"example.com")?;
    for (priority, exchange) in &mxs {
        print(f"{priority} {exchange}");
    }

    // TXT
    let _txts: List<Text> = resolver.lookup_txt(&"_dmarc.example.com")?;

    // SRV — pełna złożona nazwa usługi; zwraca (priorytet, waga, port, cel)
    let _srv: List<(Int, Int, Int, Text)> = resolver.lookup_srv(&"_imap._tcp.example.com")?;

    // NS
    let _ns: List<Text> = resolver.lookup_ns(&"example.com")?;

    // PTR — wyszukiwanie odwrotne
    let _name: Text = resolver.lookup_ptr(addr)?;
    Result.Ok(())
}
```

CNAME i SOA nie mają dedykowanych metod pomocniczych; odpytuj o nie przez ogólną metodę `query`.

### Dowolny typ zapytania {#arbitrary-query-type}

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

`DnsRecordType` ma dziesięć wariantów: `A`, `AAAA`, `CNAME`, `MX`, `TXT`, `NS`, `PTR`, `SRV`, `SOA` oraz `ANY`. Każdy `DnsRecordEntry` łączy `record: DnsRecord` z jego `ttl: Int` w sekundach.

## Buforowanie w pamięci podręcznej {#caching}

:::caution{title="Brak wbudowanej pamięci podręcznej DNS"}
`core.net.dns` nie utrzymuje wewnętrznej pamięci podręcznej odpowiedzi. Każde wywołanie `lookup`, `query` lub wolnych funkcji wyszukiwania odpytuje serwer nazw bezpośrednio.

Jeśli Twoja aplikacja potrzebuje buforowania DNS, przechowuj wyniki we własnej pamięci podręcznej (na przykład indeksowanej parą `(hostname, DnsRecordType)` i wygasającej według pola `ttl` zwracanego w każdym `DnsRecordEntry`).
:::

## DNS-over-HTTPS (DoH) {#dns-over-https-doh}

:::caution{title="Niedostępne"}
`core.net.dns` nie zawiera transportu DNS-over-HTTPS (DoH). `Resolver` komunikuje się po zwykłym UDP z przełączeniem awaryjnym na TCP (albo bezpośrednio po TCP przez `.use_tcp(true)`). Jeśli potrzebujesz DoH, zakoduj komunikaty sieciowe i wysyłaj żądania HTTPS za pomocą [`Http1Client`](/pl/docs/cookbook/http-client) do wybranego punktu końcowego DoH.
:::

## Funkcje pomocnicze walidacji {#validation-helpers}

`core.net.dns` eksportuje `is_ip_address(&Text) -> Bool` oraz `is_valid_domain(&Text) -> Bool`, dzięki czemu możesz unikać wysyłania zapytań DNS dla literałów IP lub niepoprawnych nazw hostów:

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

## Rozwiązywanie zbiorcze z przeciwciśnieniem {#bulk-resolution-with-backpressure}

Aby rozwiązywać wiele nazw hostów współbieżnie bez przeciążania serwera nazw, ogranicz współbieżność za pomocą `core.async.semaphore.AsyncSemaphore` wewnątrz `nursery` i chroń wspólną mapę wynikową za pomocą `Mutex`:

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

## Błędy DNS {#dns-errors}

`core.net.dns.DnsError` definiuje 13 wariantów:

| Wariant `DnsError` | Znaczenie |
|---|---|
| `NotFound` | Domena nie istnieje (`NXDOMAIN`). |
| `HostNotFound` | Nie udało się znaleźć hosta. |
| `TryAgain` | Tymczasowy błąd wyszukiwania; można bezpiecznie ponowić. |
| `NoRecovery` | Nienaprawialny błąd resolvera. |
| `NoData` | Poprawna nazwa domeny, ale brak rekordów żądanego typu. |
| `Timeout` | Nie otrzymano odpowiedzi w skonfigurowanym limicie czasu. |
| `ServerError` | Błąd serwera nazw (`SERVFAIL` / `NOTIMP`). |
| `InvalidName` | Składniowo niepoprawna nazwa domeny. |
| `InvalidResponse` | Uszkodzona odpowiedź DNS (`FORMERR` lub błąd dekodowania). |
| `NetworkError(Text)` | Błąd bazowego gniazda lub sieci. |
| `Truncated` | Odpowiedź UDP została obcięta (flaga `TC`) i wymaga TCP. |
| `Refused` | Serwer nazw odrzucił zapytanie (`REFUSED`). |
| `Other(Text)` | Dowolny inny błąd DNS z komunikatem opisowym. |

## Testowanie {#testing}

:::caution{title="Brak wbudowanego kontekstu pozorowanego"}
`core.net.dns` nie dostarcza `MockResolver`, a `Resolver` jest zwykłą wartością, a nie `context` do wstrzykiwania zależności.
:::

Do testów offline skieruj `Resolver` na testowy serwer nazw na pętli zwrotnej (loopback):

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
        // Na niepowiązanym porcie loopback system operacyjny może zwrócić błąd
        // sieciowy zamiast `Timeout`; obsłuż rzeczywisty wariant błędu.
        Result.Err(err) => print(f"lookup failed: {err}"),
    }
}
```

Wolne funkcje (`lookup_host`, `lookup_addr`, `resolve` oraz ich odpowiedniki `_async`) odczytują konfigurację resolvera systemowego i nie mogą zostać przekierowane na testowy serwer nazw; używaj skonfigurowanego `Resolver`, gdy testy muszą pozostać odizolowane od sieci publicznej.

## Zobacz też {#see-also}

- **[`stdlib/net`](/pl/docs/stdlib/net)** — pełne API resolvera i typy rekordów.
- **[Serwer echa TCP](/pl/docs/cookbook/tcp)** — wykorzystuje rozwiązywanie przez `ToSocketAddrs`.
- **[Klient HTTP](/pl/docs/cookbook/http-client)** — pod spodem używa rozwiązywania DNS.
- **[Odporność](/pl/docs/cookbook/resilience)** — wzorce ponawiania i wyłączników awaryjnych wokół wywołań sieciowych.
