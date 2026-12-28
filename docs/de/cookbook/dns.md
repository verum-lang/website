---
title: DNS-Auflösung
description: Hostnamen auflösen — A, AAAA, MX, TXT, SRV, CNAME, PTR — mit asynchronen Lookups und eigenen Resolvern.
locale: "de"
canonicalId: "cookbook/dns"
canonicalSha256: "cbde6aa56a56f1e0"
slug: "/de/docs/cookbook/dns"
---

# DNS-Auflösung {#dns-lookup}

Verum liefert einen reinen Verum-DNS-Client (RFC 1035 über UDP mit
TCP-Fallback) mit, dessen Protokollimplementierung kein
libc-`getaddrinfo` benötigt. Der zugrunde liegende Socket-Pfad des
Host-Interpreters kann libc nutzen; generierter AOT-Transport muss die
[strikte Target-Grenze](/de/docs/architecture/no-libc-architecture)
einhalten. Die freien Async-Funktionen nehmen an der Async-Laufzeit teil
und respektieren Timeouts und strukturierte Nebenläufigkeit.

## Schnellstart {#quick-start}

Konfigurieren Sie einen benutzerdefinierten reinen Verum-`Resolver` und prüfen
Sie einen typisierten `DnsRecord`-Wert offline ohne externe
Netzwerkabhängigkeiten:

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

## Vorwärtsauflösung {#forward-resolution}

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

Ausgabe:

```text
example.com -> 93.184.216.34
example.com -> 2606:2800:220:1:248:1893:25c8:1946
```

`lookup_host_async(host)` gibt sowohl A- als auch AAAA-Einträge als
`List<IpAddr>` zurück. Die familienspezifischen Funktionen sind synchron
— es gibt kein `lookup_host_v4_async` oder `lookup_host_v6_async`:

```verum
fn lookup_families(host: &Text) -> Result<(List<Ipv4Addr>, List<Ipv6Addr>), DnsError> {
    let v4 = lookup_host_v4(host)?;
    let v6 = lookup_host_v6(host)?;
    Result.Ok((v4, v6))
}
```

Die Async-Oberfläche von `core.net.dns` besteht aus drei freien
Funktionen — `lookup_host_async`, `lookup_addr_async` und
`resolve_async`. Jede andere Funktion im Modul, einschließlich jeder
`Resolver`-Methode, ist synchron.

## Rückwärtsauflösung (PTR) {#reverse-resolution-ptr}

```verum
mount core.net.{IpAddr, Ipv4Addr, lookup_addr_async};

async fn print_ptr() {
    let addr = IpAddr.V4(Ipv4Addr.new(1, 1, 1, 1));
    match lookup_addr_async(&addr).await {
        Result.Ok(name) => print(f"{addr} -> {name}"),
        Result.Err(e)   => eprint(f"dns: {e:?}"),
    }
}
// Ausgabe: 1.1.1.1 -> one.one.one.one
```

PTR-Lookups werden von den meisten öffentlichen Resolvern ratenbegrenzt.
Wiederholen Sie mit Backoff, wenn Sie Massen-Rückwärtsauflösung
benötigen — siehe [Resilienz](/de/docs/cookbook/resilience).

## Auflösung für `connect()` {#resolve-for-connect}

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

`TcpStream.connect_async` ist generisch über jedes `ToSocketAddrs`-Ziel,
sodass Sie `resolve_async` im Großteil Ihres Codes nicht direkt aufrufen
müssen:

```verum
mount core.net.TcpStream;

async fn connect_direct() -> Result<TcpStream, core.io.IoError> {
    // Implizite DNS-Auflösung + Verbindungsaufbau:
    TcpStream.connect_async("example.com:443").await
}
```

Unter der Haube löst `ToSocketAddrs` den Hostnamen auf, probiert jede
resultierende Adresse der Reihe nach durch und gibt den ersten
erfolgreichen Socket zurück.

### Happy-Eyeballs-Verbindungsaufbau {#happy-eyeballs-connect}

:::caution{title="Nicht verfügbar"}
Happy-Eyeballs (RFC 8305 — Wettrennen zwischen IPv4 und IPv6 mit
Vorsprung für IPv6) ist nicht implementiert. Weder
`TcpStream.connect_happy_eyeballs_async` noch `HappyEyeballsOptions`
existiert in `core.net`.

`TcpStream.connect` und `TcpStream.connect_async` lösen über
`ToSocketAddrs` auf und probieren die zurückgegebenen Adressen
sequenziell durch:

```verum
mount core.net.TcpStream;

async fn connect_examples() -> Result<(), core.io.IoError> {
    let _sync_stream = TcpStream.connect((&"example.com", 443))?;
    let _async_stream = TcpStream.connect_async((&"example.com", 443)).await?;
    Result.Ok(())
}
```

Da der Durchlauf sequenziell erfolgt, verursacht eine unerreichbare
Adresse ihr volles Connect-Timeout, bevor die nächste Adresse probiert
wird. Wenn Sie paralleles Adress-Racing benötigen, lassen Sie die
Verbindungsaufbauten der Kandidaten explizit mit `select` gegeneinander
antreten.
:::

## Eigener Resolver {#custom-resolver}

Verwenden Sie einen `Resolver`, wenn Sie Folgendes benötigen:

- Einen bestimmten Satz von Nameservern.
- Ein vom Standard abweichendes Timeout oder Wiederholungsbudget.
- Record-Typen über A und AAAA hinaus.

```verum
mount core.net.{Ipv4Addr, Resolver};

fn build_resolver() -> Resolver {
    Resolver.new()
        .nameserver_ip(Ipv4Addr.new(1, 1, 1, 1))   // Cloudflare
        .nameserver_ip(Ipv4Addr.new(8, 8, 8, 8))   // Google
        .timeout_ms(3_000)
        .retries(2)
        .use_tcp(false)          // Zuerst UDP, TCP-Fallback bei Kürzung
        .search_domain("corp.internal")
        .ndots(1)
}
```

Die Builder-Oberfläche von `Resolver` umfasst `new`, `system`,
`nameserver`, `nameserver_ip`, `timeout_ms`, `retries`, `search_domain`,
`ndots` und `use_tcp`. DNSSEC-Validierung und Caching pro Resolver sind
nicht enthalten.

### Record-Typen {#record-types}

Alle Abfragemethoden auf `Resolver` sind **synchron**. Keine der drei
freien Async-Funktionen (`lookup_host_async`, `lookup_addr_async`,
`resolve_async`) nimmt einen `Resolver` entgegen. Rufen Sie diese Methoden
direkt auf oder lagern Sie sie mit `spawn_blocking` aus einem
Async-Executor aus:

```verum
mount core.net.{DnsError, IpAddr, Resolver};

fn query_records(resolver: &Resolver, addr: &IpAddr) -> Result<(), DnsError> {
    // A + AAAA zusammen
    let _ips: List<IpAddr> = resolver.lookup(&"example.com")?;

    // MX — (Priorität, Exchange)
    let mxs: List<(Int, Text)> = resolver.lookup_mx(&"example.com")?;
    for (priority, exchange) in &mxs {
        print(f"{priority} {exchange}");
    }

    // TXT
    let _txts: List<Text> = resolver.lookup_txt(&"_dmarc.example.com")?;

    // SRV — vollständig zusammengesetzter Dienstname; liefert (Priorität, Gewicht, Port, Ziel)
    let _srv: List<(Int, Int, Int, Text)> = resolver.lookup_srv(&"_imap._tcp.example.com")?;

    // NS
    let _ns: List<Text> = resolver.lookup_ns(&"example.com")?;

    // PTR — Rückwärtsauflösung
    let _name: Text = resolver.lookup_ptr(addr)?;
    Result.Ok(())
}
```

CNAME und SOA haben keine eigene Komfortmethode; fragen Sie sie über die
allgemeine Methode `query` ab.

### Beliebiger Abfragetyp {#arbitrary-query-type}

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

`DnsRecordType` besitzt zehn Varianten: `A`, `AAAA`, `CNAME`, `MX`, `TXT`,
`NS`, `PTR`, `SRV`, `SOA` und `ANY`. Jeder `DnsRecordEntry` paart einen
`record: DnsRecord` mit seiner `ttl: Int` in Sekunden.

## Caching {#caching}

:::caution{title="Kein eingebauter DNS-Cache"}
`core.net.dns` unterhält keinen internen Antwort-Cache. Jeder Aufruf von
`lookup`, `query` oder der freien Lookup-Funktionen fragt direkt einen
Nameserver ab.

Wenn Ihre Anwendung DNS-Caching benötigt, speichern Sie die Ergebnisse in
Ihrem eigenen Cache (beispielsweise mit `(hostname, DnsRecordType)` als
Schlüssel und Ablaufsteuerung über das Feld `ttl` jedes `DnsRecordEntry`).
:::

## DNS-over-HTTPS (DoH) {#dns-over-https-doh}

:::caution{title="Nicht verfügbar"}
`core.net.dns` enthält keinen Transport für DNS-over-HTTPS (DoH).
`Resolver` kommuniziert über reines UDP mit TCP-Fallback (oder direkt
über TCP mittels `.use_tcp(true)`). Wenn Sie DoH benötigen, kodieren Sie
Wire-Nachrichten und senden HTTPS-Anfragen mit
[`Http1Client`](/de/docs/cookbook/http-client) an den von Ihnen gewählten
DoH-Endpunkt.
:::

## Validierungshelfer {#validation-helpers}

`core.net.dns` exportiert `is_ip_address(&Text) -> Bool` und
`is_valid_domain(&Text) -> Bool`, damit Sie DNS-Abfragen für IP-Literale
oder fehlerhafte Hostnamen vermeiden können:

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

## Massenauflösung mit Gegendruck {#bulk-resolution-with-backpressure}

Um viele Hostnamen nebenläufig aufzulösen, ohne den Nameserver zu
überlasten, begrenzen Sie die Nebenläufigkeit mit
`core.async.semaphore.AsyncSemaphore` innerhalb einer `nursery` und
schützen die gemeinsame Ausgabemap mit `Mutex`:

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

## DNS-Fehler {#dns-errors}

`core.net.dns.DnsError` definiert 13 Varianten:

| `DnsError`-Variante | Bedeutung |
|---|---|
| `NotFound` | Domain existiert nicht (`NXDOMAIN`). |
| `HostNotFound` | Host konnte nicht gefunden werden. |
| `TryAgain` | Vorübergehender Fehler bei der Auflösung; Wiederholung ist sicher. |
| `NoRecovery` | Nicht behebbarer Resolver-Fehler. |
| `NoData` | Gültiger Domainname, aber keine Einträge des angeforderten Typs. |
| `Timeout` | Keine Antwort innerhalb des konfigurierten Timeouts erhalten. |
| `ServerError` | Nameserver-Fehler (`SERVFAIL` / `NOTIMP`). |
| `InvalidName` | Syntaktisch ungültiger Domainname. |
| `InvalidResponse` | Fehlerhafte DNS-Antwort (`FORMERR` oder Dekodierungsfehler). |
| `NetworkError(Text)` | Zugrunde liegender Socket- oder Netzwerkfehler. |
| `Truncated` | UDP-Antwort wurde abgeschnitten (`TC`-Flag) und erfordert TCP. |
| `Refused` | Nameserver hat die Abfrage verweigert (`REFUSED`). |
| `Other(Text)` | Jeder sonstige DNS-Fehler mit beschreibender Meldung. |

## Testen {#testing}

:::caution{title="Kein eingebauter Mock-Kontext"}
`core.net.dns` liefert keinen `MockResolver` mit, und `Resolver` ist ein
einfacher Wert statt eines Dependency-Injection-`context`.
:::

Richten Sie für Offline-Tests einen `Resolver` auf einen
Fixture-Nameserver auf dem Loopback:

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
        // Gegen einen ungebundenen Loopback-Port gibt das Betriebssystem
        // möglicherweise einen Netzwerkfehler statt `Timeout` zurück;
        // behandeln Sie die tatsächliche Fehlervariante.
        Result.Err(err) => print(f"lookup failed: {err}"),
    }
}
```

Die freien Funktionen (`lookup_host`, `lookup_addr`, `resolve` und ihre
`_async`-Gegenstücke) lesen die System-Resolver-Konfiguration und lassen
sich nicht auf einen Fixture-Nameserver umleiten; verwenden Sie einen
konfigurierten `Resolver`, wenn Tests das öffentliche Netzwerk nicht
berühren dürfen.

## Siehe auch {#see-also}

- **[`stdlib/net`](/de/docs/stdlib/net)** — vollständige Resolver-API und
  Record-Typen.
- **[TCP-Echo-Server](/de/docs/cookbook/tcp)** — nutzt
  `ToSocketAddrs`-Auflösung.
- **[HTTP-Client](/de/docs/cookbook/http-client)** — nutzt DNS-Auflösung
  unter der Haube.
- **[Resilienz](/de/docs/cookbook/resilience)** — Retry- und
  Circuit-Breaker-Muster rund um Netzwerkaufrufe.
