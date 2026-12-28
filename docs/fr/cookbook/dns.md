---
title: "Résolution DNS"
description: "Résoudre des noms d'hôtes — A, AAAA, MX, TXT, SRV, CNAME, PTR — avec résolutions asynchrones et résolveurs personnalisés."
locale: "fr"
canonicalId: "cookbook/dns"
canonicalSha256: "cbde6aa56a56f1e0"
slug: "/fr/docs/cookbook/dns"
---

# Résolution DNS {#dns-lookup}

Verum fournit un client DNS en pur Verum (RFC 1035 sur UDP avec repli TCP)
dont l'implémentation protocolaire ne nécessite pas `getaddrinfo` de la libc.
Le chemin de socket sous-jacent de l'interpréteur hôte peut utiliser la libc ;
le transport AOT généré doit respecter la
[frontière cible stricte](/fr/docs/architecture/no-libc-architecture).
Les fonctions libres asynchrones participent au runtime asynchrone et respectent
les délais d'expiration et la concurrence structurée.

## Démarrage rapide {#quick-start}

Configurez un `Resolver` personnalisé en pur Verum et inspectez une valeur typée
`DnsRecord` hors ligne sans dépendance réseau externe :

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

## Résolution directe {#forward-resolution}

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

Sortie :

```text
example.com -> 93.184.216.34
example.com -> 2606:2800:220:1:248:1893:25c8:1946
```

`lookup_host_async(host)` renvoie à la fois les enregistrements A et AAAA sous
forme de `List<IpAddr>`. Les fonctions spécifiques à une famille sont
synchrones — il n'existe pas de `lookup_host_v4_async` ni de
`lookup_host_v6_async` :

```verum
fn lookup_families(host: &Text) -> Result<(List<Ipv4Addr>, List<Ipv6Addr>), DnsError> {
    let v4 = lookup_host_v4(host)?;
    let v6 = lookup_host_v6(host)?;
    Result.Ok((v4, v6))
}
```

La surface asynchrone de `core.net.dns` se compose de trois fonctions libres —
`lookup_host_async`, `lookup_addr_async` et `resolve_async`. Toutes les autres
fonctions du module, y compris chaque méthode de `Resolver`, sont synchrones.

## Résolution inverse (PTR) {#reverse-resolution-ptr}

```verum
mount core.net.{IpAddr, Ipv4Addr, lookup_addr_async};

async fn print_ptr() {
    let addr = IpAddr.V4(Ipv4Addr.new(1, 1, 1, 1));
    match lookup_addr_async(&addr).await {
        Result.Ok(name) => print(f"{addr} -> {name}"),
        Result.Err(e)   => eprint(f"dns: {e:?}"),
    }
}
// Sortie : 1.1.1.1 -> one.one.one.one
```

Les requêtes PTR sont limitées en débit par la plupart des résolveurs publics.
Réessayez avec un repli exponentiel (backoff) si vous avez besoin d'une
résolution inverse en masse — voir [Résilience](/fr/docs/cookbook/resilience).

## Résoudre pour `connect()` {#resolve-for-connect}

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

`TcpStream.connect_async` est générique sur toute cible `ToSocketAddrs`, si
bien que dans la plupart des programmes vous n'avez pas besoin d'appeler
`resolve_async` directement :

```verum
mount core.net.TcpStream;

async fn connect_direct() -> Result<TcpStream, core.io.IoError> {
    // Résolution DNS implicite + connexion :
    TcpStream.connect_async("example.com:443").await
}
```

En coulisses, `ToSocketAddrs` résout le nom d'hôte, essaie chaque adresse
résultante dans l'ordre et renvoie la première socket qui réussit.

### Connexion happy-eyeballs {#happy-eyeballs-connect}

:::caution{title="Non disponible"}
Happy-eyeballs (RFC 8305 — mise en concurrence d'IPv4 et d'IPv6 avec une
longueur d'avance pour IPv6) n'est pas implémenté. Ni
`TcpStream.connect_happy_eyeballs_async` ni `HappyEyeballsOptions` n'existe
dans `core.net`.

`TcpStream.connect` et `TcpStream.connect_async` résolvent via `ToSocketAddrs`
et essaient les adresses retournées séquentiellement :

```verum
mount core.net.TcpStream;

async fn connect_examples() -> Result<(), core.io.IoError> {
    let _sync_stream = TcpStream.connect((&"example.com", 443))?;
    let _async_stream = TcpStream.connect_async((&"example.com", 443)).await?;
    Result.Ok(())
}
```

Comme le parcours est séquentiel, une adresse injoignable subit l'intégralité
de son délai d'expiration de connexion avant que l'adresse suivante ne soit
tentée. Si vous avez besoin d'une mise en concurrence parallèle d'adresses,
mettez explicitement les connexions candidates en concurrence avec `select`.
:::

## Résolveur personnalisé {#custom-resolver}

Utilisez un `Resolver` lorsque vous avez besoin :

- D'un ensemble spécifique de serveurs de noms.
- D'un délai d'expiration ou d'un budget de réessais différent du défaut.
- De types d'enregistrements au-delà de A et AAAA.

```verum
mount core.net.{Ipv4Addr, Resolver};

fn build_resolver() -> Resolver {
    Resolver.new()
        .nameserver_ip(Ipv4Addr.new(1, 1, 1, 1))   // Cloudflare
        .nameserver_ip(Ipv4Addr.new(8, 8, 8, 8))   // Google
        .timeout_ms(3_000)
        .retries(2)
        .use_tcp(false)          // UDP d'abord, repli TCP en cas de troncature
        .search_domain("corp.internal")
        .ndots(1)
}
```

La surface de construction de `Resolver` comprend `new`, `system`,
`nameserver`, `nameserver_ip`, `timeout_ms`, `retries`, `search_domain`,
`ndots` et `use_tcp`. La validation DNSSEC et la mise en cache par résolveur
ne sont pas incluses.

### Types d'enregistrements {#record-types}

Toutes les méthodes de requête sur `Resolver` sont **synchrones**. Aucune des
trois fonctions libres asynchrones (`lookup_host_async`, `lookup_addr_async`,
`resolve_async`) ne prend de `Resolver`. Appelez ces méthodes directement ou
déportez-les hors d'un exécuteur asynchrone avec `spawn_blocking` :

```verum
mount core.net.{DnsError, IpAddr, Resolver};

fn query_records(resolver: &Resolver, addr: &IpAddr) -> Result<(), DnsError> {
    // A + AAAA ensemble
    let _ips: List<IpAddr> = resolver.lookup(&"example.com")?;

    // MX — (priorité, échange)
    let mxs: List<(Int, Text)> = resolver.lookup_mx(&"example.com")?;
    for (priority, exchange) in &mxs {
        print(f"{priority} {exchange}");
    }

    // TXT
    let _txts: List<Text> = resolver.lookup_txt(&"_dmarc.example.com")?;

    // SRV — nom de service complet assemblé ; renvoie (priorité, poids, port, cible)
    let _srv: List<(Int, Int, Int, Text)> = resolver.lookup_srv(&"_imap._tcp.example.com")?;

    // NS
    let _ns: List<Text> = resolver.lookup_ns(&"example.com")?;

    // PTR — résolution inverse
    let _name: Text = resolver.lookup_ptr(addr)?;
    Result.Ok(())
}
```

CNAME et SOA n'ont pas de méthode de commodité dédiée ; demandez-les via la
méthode générale `query`.

### Type de requête arbitraire {#arbitrary-query-type}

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

`DnsRecordType` comporte dix variantes : `A`, `AAAA`, `CNAME`, `MX`, `TXT`,
`NS`, `PTR`, `SRV`, `SOA` et `ANY`. Chaque `DnsRecordEntry` associe un
`record: DnsRecord` à son `ttl: Int` en secondes.

## Mise en cache {#caching}

:::caution{title="Aucun cache DNS intégré"}
`core.net.dns` ne maintient pas de cache interne de réponses. Chaque appel à
`lookup`, `query` ou aux fonctions libres de résolution interroge directement
un serveur de noms.

Si votre application a besoin de mettre en cache les réponses DNS, stockez les
résultats dans votre propre cache (par exemple indexé par
`(hostname, DnsRecordType)` et expiré à l'aide du champ `ttl` renvoyé sur
chaque `DnsRecordEntry`).
:::

## DNS-over-HTTPS (DoH) {#dns-over-https-doh}

:::caution{title="Non disponible"}
`core.net.dns` n'inclut pas de transport DNS-over-HTTPS (DoH). `Resolver`
communique en UDP simple avec repli TCP (ou directement en TCP via
`.use_tcp(true)`). Si vous avez besoin de DoH, encodez les messages sur le fil
et émettez des requêtes HTTPS à l'aide de
[`Http1Client`](/fr/docs/cookbook/http-client) vers le point de terminaison DoH
de votre choix.
:::

## Assistants de validation {#validation-helpers}

`core.net.dns` exporte `is_ip_address(&Text) -> Bool` et
`is_valid_domain(&Text) -> Bool` afin d'éviter d'émettre des requêtes DNS pour
des littéraux IP ou des noms d'hôtes mal formés :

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

## Résolution en masse avec contre-pression {#bulk-resolution-with-backpressure}

Pour résoudre de nombreux noms d'hôtes simultanément sans submerger le serveur
de noms, bornez la concurrence avec `core.async.semaphore.AsyncSemaphore` à
l'intérieur d'une `nursery` et protégez la table de sortie partagée avec un
`Mutex` :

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

## Erreurs DNS {#dns-errors}

`core.net.dns.DnsError` définit 13 variantes :

| Variante de `DnsError` | Signification |
|---|---|
| `NotFound` | Le domaine n'existe pas (`NXDOMAIN`). |
| `HostNotFound` | L'hôte est introuvable. |
| `TryAgain` | Échec temporaire de résolution ; réessai sûr. |
| `NoRecovery` | Erreur non récupérable du résolveur. |
| `NoData` | Nom de domaine valide, mais aucun enregistrement du type demandé. |
| `Timeout` | Aucune réponse reçue dans le délai configuré. |
| `ServerError` | Erreur du serveur de noms (`SERVFAIL` / `NOTIMP`). |
| `InvalidName` | Nom de domaine syntaxiquement invalide. |
| `InvalidResponse` | Réponse DNS mal formée (`FORMERR` ou échec de décodage). |
| `NetworkError(Text)` | Défaillance réseau ou socket sous-jacente. |
| `Truncated` | La réponse UDP a été tronquée (indicateur `TC`) et nécessite TCP. |
| `Refused` | Le serveur de noms a refusé la requête (`REFUSED`). |
| `Other(Text)` | Toute autre défaillance DNS accompagnée d'un message descriptif. |

## Tests {#testing}

:::caution{title="Aucun contexte de simulation intégré"}
`core.net.dns` ne fournit pas de `MockResolver`, et `Resolver` est une valeur
ordinaire plutôt qu'un `context` d'injection de dépendances.
:::

Pointez un `Resolver` vers un serveur de noms de test sur la boucle locale pour
les tests hors ligne :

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
        // Contre un port de boucle locale non lié, le système d'exploitation peut renvoyer
        // une erreur réseau plutôt que `Timeout` ; traitez la variante d'erreur réelle.
        Result.Err(err) => print(f"lookup failed: {err}"),
    }
}
```

Les fonctions libres (`lookup_host`, `lookup_addr`, `resolve` et leurs
équivalents `_async`) lisent la configuration du résolveur système et ne
peuvent pas être redirigées vers un serveur de noms de test ; utilisez un
`Resolver` configuré lorsque les tests doivent rester à l'écart du réseau
public.

## Voir aussi {#see-also}

- **[`stdlib/net`](/fr/docs/stdlib/net)** — API complète du résolveur et types
  d'enregistrements.
- **[Serveur d'écho TCP](/fr/docs/cookbook/tcp)** — utilise la résolution
  `ToSocketAddrs`.
- **[Client HTTP](/fr/docs/cookbook/http-client)** — utilise la résolution DNS
  sous le capot.
- **[Résilience](/fr/docs/cookbook/resilience)** — motifs de réessai et de
  coupe-circuit autour des appels réseau.
