---
title: "Risoluzione DNS"
description: "Risolvi nomi host — A, AAAA, MX, TXT, SRV, CNAME, PTR — con query asincrone e resolver personalizzati."
locale: "it"
canonicalId: "cookbook/dns"
canonicalSha256: "cbde6aa56a56f1e0"
slug: "/it/docs/cookbook/dns"
---

# Risoluzione DNS {#dns-lookup}

Verum include un client DNS scritto in puro Verum (RFC 1035 su UDP con
fallback su TCP) la cui implementazione di protocollo non richiede la
funzione `getaddrinfo` di libc. Il percorso socket sottostante dell'interprete
host può utilizzare libc; il trasporto AOT generato deve rispettare il
[confine rigoroso del target](/it/docs/architecture/no-libc-architecture).
Le funzioni libere asincrone partecipano al runtime async e rispettano i
timeout e la concorrenza strutturata.

## Avvio rapido {#quick-start}

Configura un `Resolver` personalizzato in puro Verum e ispeziona un valore
tipizzato `DnsRecord` offline senza dipendenze di rete esterne:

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

## Risoluzione diretta {#forward-resolution}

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

`lookup_host_async(host)` restituisce sia i record A sia gli AAAA come
`List<IpAddr>`. Le funzioni specifiche per famiglia sono sincrone — non
esistono `lookup_host_v4_async` né `lookup_host_v6_async`:

```verum
fn lookup_families(host: &Text) -> Result<(List<Ipv4Addr>, List<Ipv6Addr>), DnsError> {
    let v4 = lookup_host_v4(host)?;
    let v6 = lookup_host_v6(host)?;
    Result.Ok((v4, v6))
}
```

La superficie asincrona di `core.net.dns` consiste di tre funzioni libere —
`lookup_host_async`, `lookup_addr_async` e `resolve_async`. Ogni altra
funzione del modulo, incluso ogni metodo di `Resolver`, è sincrona.

## Risoluzione inversa (PTR) {#reverse-resolution-ptr}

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

Le query PTR sono soggette a rate-limit dalla maggior parte dei resolver
pubblici. Riprova con backoff se hai bisogno di risoluzione inversa in blocco
— vedi [Resilienza](/it/docs/cookbook/resilience).

## Risolvere per `connect()` {#resolve-for-connect}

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

`TcpStream.connect_async` è generico su qualsiasi target `ToSocketAddrs`,
quindi nella maggior parte del codice non occorre chiamare direttamente
`resolve_async`:

```verum
mount core.net.TcpStream;

async fn connect_direct() -> Result<TcpStream, core.io.IoError> {
    // Risoluzione DNS implicita + connect:
    TcpStream.connect_async("example.com:443").await
}
```

Dietro le quinte, `ToSocketAddrs` risolve il nome host, prova ciascun
indirizzo risultante in ordine e restituisce il primo socket riuscito.

### Connessione happy-eyeballs {#happy-eyeballs-connect}

:::caution{title="Non disponibile"}
Happy-eyeballs (RFC 8305 — gara tra IPv4 e IPv6 con vantaggio iniziale per
IPv6) non è implementato. In `core.net` non esistono né
`TcpStream.connect_happy_eyeballs_async` né `HappyEyeballsOptions`.

`TcpStream.connect` e `TcpStream.connect_async` risolvono tramite
`ToSocketAddrs` e provano gli indirizzi restituiti in sequenza:

```verum
mount core.net.TcpStream;

async fn connect_examples() -> Result<(), core.io.IoError> {
    let _sync_stream = TcpStream.connect((&"example.com", 443))?;
    let _async_stream = TcpStream.connect_async((&"example.com", 443)).await?;
    Result.Ok(())
}
```

Poiché la scansione è sequenziale, un indirizzo non raggiungibile consuma il
suo intero timeout di connessione prima che venga tentato l'indirizzo
successivo. Se hai bisogno di una gara parallela tra indirizzi, metti in
competizione esplicitamente i tentativi di connessione candidati con
`select`.
:::

## Resolver personalizzato {#custom-resolver}

Usa un `Resolver` quando ti servono:

- Un insieme specifico di nameserver.
- Un timeout o un budget di tentativi non predefinito.
- Tipi di record oltre ad A e AAAA.

```verum
mount core.net.{Ipv4Addr, Resolver};

fn build_resolver() -> Resolver {
    Resolver.new()
        .nameserver_ip(Ipv4Addr.new(1, 1, 1, 1))   // Cloudflare
        .nameserver_ip(Ipv4Addr.new(8, 8, 8, 8))   // Google
        .timeout_ms(3_000)
        .retries(2)
        .use_tcp(false)          // prima UDP, fallback TCP in caso di troncamento
        .search_domain("corp.internal")
        .ndots(1)
}
```

La superficie builder su `Resolver` è `new`, `system`, `nameserver`,
`nameserver_ip`, `timeout_ms`, `retries`, `search_domain`, `ndots` e
`use_tcp`. La validazione DNSSEC e la cache per singolo resolver non sono
incluse.

### Tipi di record {#record-types}

Tutti i metodi di query su `Resolver` sono **sincroni**. Nessuna delle tre
funzioni libere asincrone (`lookup_host_async`, `lookup_addr_async`,
`resolve_async`) accetta un `Resolver`. Chiama questi metodi direttamente
oppure scaricali da un esecutore asincrono con `spawn_blocking`:

```verum
mount core.net.{DnsError, IpAddr, Resolver};

fn query_records(resolver: &Resolver, addr: &IpAddr) -> Result<(), DnsError> {
    // A + AAAA insieme
    let _ips: List<IpAddr> = resolver.lookup(&"example.com")?;

    // MX — (priority, exchange)
    let mxs: List<(Int, Text)> = resolver.lookup_mx(&"example.com")?;
    for (priority, exchange) in &mxs {
        print(f"{priority} {exchange}");
    }

    // TXT
    let _txts: List<Text> = resolver.lookup_txt(&"_dmarc.example.com")?;

    // SRV — nome completo del servizio assemblato; restituisce (priority, weight, port, target)
    let _srv: List<(Int, Int, Int, Text)> = resolver.lookup_srv(&"_imap._tcp.example.com")?;

    // NS
    let _ns: List<Text> = resolver.lookup_ns(&"example.com")?;

    // PTR — ricerca inversa
    let _name: Text = resolver.lookup_ptr(addr)?;
    Result.Ok(())
}
```

CNAME e SOA non hanno un metodo di convenienza dedicato; richiedili tramite
il metodo generale `query`.

### Tipo di query arbitrario {#arbitrary-query-type}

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

`DnsRecordType` ha dieci varianti: `A`, `AAAA`, `CNAME`, `MX`, `TXT`,
`NS`, `PTR`, `SRV`, `SOA` e `ANY`. Ciascun `DnsRecordEntry` abbina un
`record: DnsRecord` al suo `ttl: Int` in secondi.

## Caching {#caching}

:::caution{title="Nessuna cache DNS integrata"}
`core.net.dns` non mantiene una cache interna delle risposte. Ogni chiamata
a `lookup`, `query` o alle funzioni libere di ricerca interroga direttamente
un nameserver.

Se la tua applicazione necessita di caching DNS, memorizza i risultati
nella tua cache (ad esempio indicizzata per `(hostname, DnsRecordType)` e
fatta scadere usando il campo `ttl` restituito su ciascun `DnsRecordEntry`).
:::

## DNS-over-HTTPS (DoH) {#dns-over-https-doh}

:::caution{title="Non disponibile"}
`core.net.dns` non include un trasporto DNS-over-HTTPS (DoH). `Resolver`
comunica su UDP in chiaro con fallback su TCP (oppure direttamente su TCP
tramite `.use_tcp(true)`). Se hai bisogno di DoH, codifica i messaggi di
rete ed effettua richieste HTTPS usando
[`Http1Client`](/it/docs/cookbook/http-client) verso l'endpoint DoH scelto.
:::

## Helper di validazione {#validation-helpers}

`core.net.dns` esporta `is_ip_address(&Text) -> Bool` e
`is_valid_domain(&Text) -> Bool` così puoi evitare di emettere query DNS
per letterali IP o nomi host malformati:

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

## Risoluzione in blocco con backpressure {#bulk-resolution-with-backpressure}

Per risolvere molti nomi host in modo concorrente senza sovraccaricare il
nameserver, limita la concorrenza con `core.async.semaphore.AsyncSemaphore`
dentro una `nursery` e proteggi la mappa di output condivisa con `Mutex`:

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

## Errori DNS {#dns-errors}

`core.net.dns.DnsError` definisce 13 varianti:

| Variante `DnsError` | Significato |
|---|---|
| `NotFound` | Il dominio non esiste (`NXDOMAIN`). |
| `HostNotFound` | Impossibile trovare l'host. |
| `TryAgain` | Errore temporaneo di ricerca; sicuro riprovare. |
| `NoRecovery` | Errore non recuperabile del resolver. |
| `NoData` | Nome di dominio valido, ma nessun record del tipo richiesto. |
| `Timeout` | Nessuna risposta ricevuta entro il timeout configurato. |
| `ServerError` | Errore del nameserver (`SERVFAIL` / `NOTIMP`). |
| `InvalidName` | Nome di dominio sintatticamente non valido. |
| `InvalidResponse` | Risposta DNS malformata (`FORMERR` o errore di decodifica). |
| `NetworkError(Text)` | Errore sottostante del socket o della rete. |
| `Truncated` | La risposta UDP è stata troncata (flag `TC`) e richiede TCP. |
| `Refused` | Il nameserver ha rifiutato la query (`REFUSED`). |
| `Other(Text)` | Qualsiasi altro errore DNS con un messaggio descrittivo. |

## Test {#testing}

:::caution{title="Nessun contesto mock integrato"}
`core.net.dns` non include un `MockResolver`, e `Resolver` è un valore
ordinario anziché un `context` di dependency injection.
:::

Indirizza un `Resolver` verso un nameserver di fixture su loopback per i
test offline:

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
        // Contro una porta loopback non associata, il sistema operativo può
        // restituire un errore di rete anziché `Timeout`; gestisci la variante
        // d'errore effettiva.
        Result.Err(err) => print(f"lookup failed: {err}"),
    }
}
```

Le funzioni libere (`lookup_host`, `lookup_addr`, `resolve` e le rispettive
controparti `_async`) leggono la configurazione del resolver di sistema e
non possono essere reindirizzate a un nameserver di fixture; usa un
`Resolver` configurato quando i test devono restare fuori dalla rete
pubblica.

## Vedi anche {#see-also}

- **[`stdlib/net`](/it/docs/stdlib/net)** — API completa del resolver e tipi
  di record.
- **[Server echo TCP](/it/docs/cookbook/tcp)** — utilizza la risoluzione
  `ToSocketAddrs`.
- **[Client HTTP](/it/docs/cookbook/http-client)** — utilizza la risoluzione
  DNS sotto il cofano.
- **[Resilienza](/it/docs/cookbook/resilience)** — pattern di retry e circuit
  breaker attorno alle chiamate di rete.
