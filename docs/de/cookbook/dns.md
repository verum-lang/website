---
title: DNS-Auflösung
description: Hostnamen auflösen — A, AAAA, MX, TXT, SRV, CNAME, PTR — mit Caching und eigenen Resolvern.
locale: "de"
canonicalId: "cookbook/dns"
canonicalSha256: "e794260b973e16bd"
slug: "/de/docs/cookbook/dns"
---

# DNS-Auflösung {#dns-lookup}

Verum liefert einen reinen Verum-DNS-Client (RFC 1035 über UDP + TCP-Fallback) mit,
dessen Protokollimplementierung kein libc-`getaddrinfo` benötigt.
Der zugrunde liegende Socket-Pfad des Host-Interpreters kann libc nutzen; generierter
AOT-Transport muss die [strikte Target-Grenze](/de/docs/architecture/no-libc-architecture)
einhalten. Der Client nimmt an der Async-Laufzeit teil und respektiert Abbruch,
Timeouts und strukturierte Nebenläufigkeit.

## Vorwärtsauflösung {#forward-resolution}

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

Ausgabe:

```
example.com -> 93.184.216.34
example.com -> 2606:2800:220:1:248:1893:25c8:1946
```

`lookup_host_async(host)` gibt **alle** A- + AAAA-Einträge als
`List<IpAddr>` zurück. Die familienspezifischen Formen sind SYNCHRON — es gibt kein
`lookup_host_v4_async` / `lookup_host_v6_async`:

```verum
lookup_host_v4(host)      // Result<List<Ipv4Addr>, DnsError>
lookup_host_v6(host)      // Result<List<Ipv6Addr>, DnsError>
```

Die gesamte Async-Oberfläche von `core.net.dns` besteht aus drei freien Funktionen —
`lookup_host_async`, `lookup_addr_async`, `resolve_async`. Alles andere,
einschließlich jeder `Resolver`-Methode, ist synchron.

## Rückwärtsauflösung (PTR) {#reverse-resolution-ptr}

```verum
let addr = IpAddress.V4(Ipv4Addr.new(1, 1, 1, 1));
match lookup_addr_async(&addr).await {
    Result.Ok(name) => print(f"{addr} -> {name}"),
    Result.Err(e)   => eprint(f"dns: {e:?}"),
}
// Ausgabe: 1.1.1.1 -> one.one.one.one
```

PTR-Lookups werden von den meisten öffentlichen Resolvern ratenbegrenzt. Wiederholen Sie
mit Backoff, wenn Sie Massen-Rückwärtsauflösung benötigen — siehe
[Resilienz](/de/docs/cookbook/resilience).

## Auflösung für `connect()` {#resolve-for-connect}

```verum
let addrs: List<SocketAddr> =
    resolve_async("example.com", 443).await?;

let stream = TcpStream.connect_addr_async(&addrs[0]).await?;
```

`TcpStream.connect_async` ist bereits generisch über alles, was
`ToSocketAddrs` implementiert, sodass Sie in den meisten Programmen `resolve_async`
nie direkt aufrufen:

```verum
// Implizites DNS + Connect:
let stream = TcpStream.connect_async("example.com:443").await?;
```

Unter der Haube löst `ToSocketAddrs` den Namen auf, probiert jede
resultierende Adresse der Reihe nach durch (standardmäßig IPv6 zuerst) und gibt den
ersten erfolgreichen Socket zurück.

### Happy-Eyeballs-Verbindungsaufbau {#happy-eyeballs-connect}

:::caution{title="Nicht ausgeliefert"}
Happy-Eyeballs (RFC 8305 — Wettrennen zwischen IPv4 und IPv6 mit Vorsprung für v6)
ist **nicht implementiert**. Weder `TcpStream.connect_happy_eyeballs_async` noch
`HappyEyeballsOptions` existiert in `core/`.

Was heute ausgeliefert wird, probiert die aufgelösten Adressen **der Reihe nach**,
IPv6 zuerst, und gibt den ersten Socket zurück, der verbindet:

```verum
// Synchron und asynchron; beide lösen über `ToSocketAddrs` auf
// und gehen die Adressliste sequenziell durch.
let stream = TcpStream.connect(("example.com", 443))?;
let stream = TcpStream.connect_async(("example.com", 443)).await?;
```

Der praktische Unterschied liegt im Fehlerfall: Ein sequenzieller Durchlauf zahlt das
volle Connect-Timeout bei einer unerreichbaren IPv6-Adresse, bevor er IPv4
probiert — genau die Latenz, die Happy-Eyeballs beseitigen soll. Wenn Sie das
Rennverhalten jetzt brauchen, führen Sie die beiden Connects selbst unter `select` aus.
:::

## Eigener Resolver {#custom-resolver}

Verwenden Sie einen `Resolver`, wenn Sie Folgendes benötigen:

- Einen bestimmten Satz von Nameservern.
- Ein vom Standard abweichendes Timeout oder Wiederholungsbudget.
- Einen von Ihrem übrigen Prozess getrennten Cache.
- Record-Typen über A/AAAA hinaus.

```verum
let resolver = Resolver.new()
    .nameserver_ip(Ipv4Addr.new(1, 1, 1, 1))   // Cloudflare
    .nameserver_ip(Ipv4Addr.new(8, 8, 8, 8))   // Google
    .timeout_ms(3_000)
    .retries(2)
    .use_tcp(false)          // Zuerst UDP, TCP-Fallback bei Kürzung
    .search_domain("corp.internal")
    .ndots(1);
```

Der vollständige Builder umfasst `new`, `system`, `nameserver`, `nameserver_ip`,
`timeout_ms`, `retries`, `search_domain`, `ndots`, `use_tcp` — das ist
alles. Es gibt keine DNSSEC-Validierung und keinen Cache pro Resolver.

### Record-Typen {#record-types}

**Die Abfragemethoden von `Resolver` sind SYNCHRON.** Die gesamte
Async-Oberfläche des Moduls besteht aus drei freien Funktionen — `lookup_host_async`,
`lookup_addr_async`, `resolve_async` — und keine davon nimmt einen
`Resolver` entgegen. Rufen Sie die Methoden unten direkt auf oder verlagern Sie den
Aufruf selbst vom Executor weg.

```verum
// A + AAAA zusammen — es gibt kein separates lookup_a / lookup_aaaa
let ips = resolver.lookup("example.com")?;              // List<IpAddr>

// MX — Priorität gepaart mit dem Exchange-Host
let mxs = resolver.lookup_mx("example.com")?;           // List<(Int, Text)>
for (priority, exchange) in &mxs { print(f"{priority} {exchange}"); }

// TXT
let txts = resolver.lookup_txt("_dmarc.example.com")?;  // List<Text>

// SRV — EIN Name, bereits zusammengesetzt; nicht (service, proto, domain)
let srv = resolver.lookup_srv("_imap._tcp.example.com")?;
// List<(Int, Int, Int, Text)> — Priorität, Gewicht, Port, Ziel

// NS
let ns = resolver.lookup_ns("example.com")?;            // List<Text>

// PTR — Rückwärtsauflösung
let name = resolver.lookup_ptr(&addr)?;                 // Text
```

CNAME und SOA haben keine eigene Methode. Sie erreichen sie über `query`,
die allgemeine Form:

### Beliebiger Abfragetyp {#arbitrary-query-type}

```verum
let entries = resolver.query("example.com", DnsRecordType.A)?;
// List<DnsRecordEntry> — jedes ist { record: DnsRecord, ttl: Int }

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

`DnsRecordType` ist `A | AAAA | CNAME | MX | TXT | NS | PTR | SRV | SOA |
ANY`. Beachten Sie, dass der Record eine TTL bei sich trägt — der Eintrag ist das Paar,
nicht der Record allein.

## Caching {#caching}

:::danger{title="Es gibt keinen Cache"}

`grep -ci cache core/net/dns.vr` → **0**. Jede
Abfrage geht an einen Nameserver.

Dieser Abschnitt dokumentierte früher `cache_clear()`,
`cache_invalidate(host)`, `cache_stats()` mit einer `hit_rate`, einen
`Resolver.new().cache_capacity(0)`-Builder für deterministische Tests sowie
eine Angabe „~50 ns (ein Hash-Map-Lookup)“ für einen Cache-Treffer. Keiner dieser
Namen existiert, also wurde nichts davon gemessen — eine Leistungszahl an einem
nicht existierenden Mechanismus ist das deutlichste Zeichen dafür, dass sich eine
Seite von ihrer Bibliothek entfernt hat.

Wenn Sie Caching benötigen, halten Sie die Ergebnisse selbst vor: `lookup` gibt eine
`List<IpAddr>` zurück und `query` gibt `List<DnsRecordEntry>` zurück, dessen `ttl`-Feld
der Wert ist, an dem ein Cache seinen Ablauf ausrichten würde.

:::

## DNS-over-HTTPS (DoH) {#dns-over-https-doh}

:::caution{title="Nicht ausgeliefert"}
`DnsTransport` und `with_transport` existieren nicht, und die Datei hat keinerlei
HTTPS-Seite:

```
grep -rlE 'DnsTransport|with_transport' core/ --include='*.vr' | wc -l  # 0
grep -cEi 'doh|dns-query|https' core/net/dns.vr                         # 0
```

`Resolver` ist real (`grep -n 'type Resolver' core/net/dns.vr`); sein
Builder ist `nameserver`, `nameserver_ip`,
`timeout_ms`, `retries`, `search_domain`, `ndots` und `use_tcp` — reines
UDP mit TCP-Fallback. Die folgende Skizze zeigt, wie ein DoH-Transport aussehen würde.
:::

Ein DoH-Transport würde wie die folgende Skizze aussehen. Sie ist nicht aufrufbar:
Weder `DnsTransport` noch `with_transport` existiert, und der Satz, der früher darunter
stand — dass DoH den HTTPS-Pool des Prozesses für verbindungsbezogene Authentifizierung
wiederverwendet — war eine Behauptung über einen Mechanismus ohne Code dahinter.

```verum
// NUR SKIZZE — kompiliert nicht. Nichts hiervon ist deklariert.
let resolver = Resolver.new()
    .with_transport(DnsTransport.Https {
        endpoint: url#"https://cloudflare-dns.com/dns-query",
        ech: true,                       // Encrypted Client Hello
    });
```

Was `Resolver` tatsächlich bietet, ist reines UDP mit TCP-Fallback:
`.nameserver(&addr)`, `.nameserver_ip(ip)`, `.timeout_ms(ms)`,
`.retries(n)`, `.search_domain(d)`, `.ndots(n)`, `.use_tcp(bool)`.

## Validierungshelfer {#validation-helpers}

Vermeiden Sie eine DNS-Abfrage für etwas, das bereits ein IP-Literal oder
ein offensichtlich ungültiger Name ist:

```verum
fn should_resolve(input: &Text) -> Bool {
    !is_ip_address(input) &&
    is_valid_domain(input) &&
    input.len() <= 253                     // max. FQDN-Länge
}

if should_resolve(host) {
    lookup_host_async(host).await
} else if is_ip_address(host) {
    Result.Ok([parse_ip(host)?])    // bereits eine IP
} else {
    Result.Err(DnsError.InvalidName)
}
```

## Massenauflösung mit Gegendruck {#bulk-resolution-with-backpressure}

Tausende von Hostnamen auflösen? Begrenzen Sie die Nebenläufigkeit mit einem
`Semaphore` und einer `nursery`:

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

## DNS-Fehler {#dns-errors}

| `DnsError`-Variante      | Bedeutung                                           |
|--------------------------|-----------------------------------------------------|
| `NoRecords`              | Die Abfrage war erfolgreich, lieferte aber keine Einträge. |
| `NxDomain`               | Laut Nameserver existiert die Domain nicht.         |
| `ServFail`               | Vorübergehender Fehler des Nameservers. Wiederholen.|
| `Refused`                | Der Nameserver hat die Antwort verweigert (Richtlinie). |
| `Timeout`                | Keine Antwort innerhalb des konfigurierten Timeouts. |
| `InvalidName`            | Syntaktisch ungültiger Hostname.                    |
| `InvalidResponse`        | Fehlerhafte Antwort vom Server.                     |
| `DnssecValidationFailed` | DNSSEC aktiviert und Validierung fehlgeschlagen.    |
| `Transport(e)`           | Zugrunde liegender E/A-Fehler.                      |

## Testen {#testing}

:::caution{title="Nicht ausgeliefert"}
`MockResolver` existiert nicht — null Deklarationen in `core/` — und
`Resolver` ist kein Kontext, sodass das `provide Resolver = mock in { … }`,
das dieser Abschnitt früher zeigte, ebenfalls nicht geschrieben werden konnte. Beide
Hälften des Beispiels nannten Maschinerie ohne Code dahinter.
:::

`Resolver` ist ein Wert, sodass ein Test ihn auf einen Nameserver richtet, den er
selbst kontrolliert, statt den Typ zu ersetzen:

```verum
// Ein Resolver, der auf einen Fixture-Nameserver auf dem Loopback zeigt. `retries`
// und `timeout_ms` verhindern, dass ein Test hängt, wenn die Fixture ausgefallen ist.
let resolver = Resolver.new()
    .nameserver_ip(Ipv4Addr.new(127, 0, 0, 1))
    .timeout_ms(200)
    .retries(0)
    .use_tcp(false);

match resolver.lookup(&"example.com") {
    Result.Ok(ips)  => assert(ips.len() > 0),
    // Läuft man gegen ein Loopback ohne lauschenden Dienst, ist der Fehler
    // NICHT `Timeout` — gemessen. Matchen Sie die Variante, die Sie tatsächlich erwarten,
    // statt anzunehmen, dass ein toter Port einen Timeout erzeugt.
    Result.Err(err) => print(f"lookup failed: {err}"),
}
```

Die freien Funktionen (`lookup_host`, `lookup_addr`, `resolve`) lesen die
Systemkonfiguration und lassen sich nirgendwohin umleiten; daher nutzt ein Test, der
das Netzwerk nicht berühren darf, einen `Resolver` und dessen Methoden.

## Siehe auch {#see-also}

- **[`stdlib/net`](/de/docs/stdlib/net)** — vollständige Resolver-API und Record-Typen.
- **[TCP-Echo-Server](/de/docs/cookbook/tcp)** — nutzt `ToSocketAddrs`-Auflösung.
- **[HTTP-Client](/de/docs/cookbook/http-client)** — nutzt DNS unter der Haube.
- **[Resilienz](/de/docs/cookbook/resilience)** — Retry- / Circuit-Breaker um DNS-Aufrufe.
