---
title: "Résolution DNS"
description: "Résoudre des noms d'hôtes — A, AAAA, MX, TXT, SRV, CNAME, PTR — avec mise en cache et résolveurs personnalisés."
locale: "fr"
canonicalId: "cookbook/dns"
canonicalSha256: "e794260b973e16bd"
slug: "/fr/docs/cookbook/dns"
---

# Résolution DNS {#dns-lookup}

Verum fournit un client DNS en pur Verum (RFC 1035 sur UDP + repli TCP)
dont l'implémentation protocolaire ne nécessite pas `getaddrinfo` de la libc.
Le chemin de socket sous-jacent de l'interpréteur hôte peut utiliser la libc ; le transport AOT
généré doit respecter la [frontière cible stricte](/fr/docs/architecture/no-libc-architecture).
Le client participe au runtime asynchrone et respecte l'annulation,
les délais d'expiration et la concurrence structurée.

## Résolution directe {#forward-resolution}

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

Sortie :

```
example.com -> 93.184.216.34
example.com -> 2606:2800:220:1:248:1893:25c8:1946
```

`lookup_host_async(host)` renvoie **tous** les enregistrements A + AAAA sous forme de
`List<IpAddr>`. Les formes spécifiques à une famille sont SYNCHRONES — il n'existe pas de
`lookup_host_v4_async` / `lookup_host_v6_async` :

```verum
lookup_host_v4(host)      // Result<List<Ipv4Addr>, DnsError>
lookup_host_v6(host)      // Result<List<Ipv6Addr>, DnsError>
```

Toute la surface asynchrone de `core.net.dns` tient en trois fonctions libres —
`lookup_host_async`, `lookup_addr_async`, `resolve_async`. Tout le
reste, y compris chaque méthode de `Resolver`, est synchrone.

## Résolution inverse (PTR) {#reverse-resolution-ptr}

```verum
let addr = IpAddress.V4(Ipv4Addr.new(1, 1, 1, 1));
match lookup_addr_async(&addr).await {
    Result.Ok(name) => print(f"{addr} -> {name}"),
    Result.Err(e)   => eprint(f"dns: {e:?}"),
}
// Sortie : 1.1.1.1 -> one.one.one.one
```

Les requêtes PTR sont limitées en débit par la plupart des résolveurs publics. Réessayez avec
un repli exponentiel (backoff) si vous avez besoin d'une résolution inverse en masse — voir
[Résilience](/fr/docs/cookbook/resilience).

## Résoudre pour `connect()` {#resolve-for-connect}

```verum
let addrs: List<SocketAddr> =
    resolve_async("example.com", 443).await?;

let stream = TcpStream.connect_addr_async(&addrs[0]).await?;
```

`TcpStream.connect_async` est déjà générique sur tout ce qui
implémente `ToSocketAddrs`, de sorte que dans la plupart des programmes vous n'appelez jamais
`resolve_async` directement :

```verum
// DNS implicite + connexion :
let stream = TcpStream.connect_async("example.com:443").await?;
```

En coulisses, `ToSocketAddrs` résout le nom, essaie chaque
adresse résultante dans l'ordre (IPv6 en premier par défaut) et renvoie la
première socket qui réussit.

### Connexion happy-eyeballs {#happy-eyeballs-connect}

:::caution{title="Non livré"}
Happy-eyeballs (RFC 8305 — mise en concurrence d'IPv4 et d'IPv6 avec une longueur d'avance pour
v6) n'est **pas implémenté**. Ni
`TcpStream.connect_happy_eyeballs_async` ni `HappyEyeballsOptions`
n'existe dans `core/`.

Ce qui est livré aujourd'hui essaie les adresses résolues **dans l'ordre**, IPv6 en premier,
et renvoie la première socket qui se connecte :

```verum
// Synchrone, et asynchrone ; les deux résolvent via `ToSocketAddrs`
// et parcourent la liste d'adresses séquentiellement.
let stream = TcpStream.connect(("example.com", 443))?;
let stream = TcpStream.connect_async(("example.com", 443)).await?;
```

La différence pratique réside dans le cas d'échec : un parcours séquentiel paie le
délai d'expiration de connexion complet sur une adresse IPv6 injoignable avant d'essayer
IPv4, ce qui est précisément la latence que happy-eyeballs vise à éliminer. Si vous avez besoin
de la mise en concurrence maintenant, lancez les deux connexions sous `select` vous-même.
:::

## Résolveur personnalisé {#custom-resolver}

Utilisez un `Resolver` lorsque vous avez besoin :

- D'un ensemble spécifique de serveurs de noms.
- D'un délai d'expiration ou d'un budget de réessais différent du défaut.
- D'un cache distinct du reste de votre processus.
- De types d'enregistrements au-delà de A/AAAA.

```verum
let resolver = Resolver.new()
    .nameserver_ip(Ipv4Addr.new(1, 1, 1, 1))   // Cloudflare
    .nameserver_ip(Ipv4Addr.new(8, 8, 8, 8))   // Google
    .timeout_ms(3_000)
    .retries(2)
    .use_tcp(false)          // UDP d'abord, repli TCP en cas de troncature
    .search_domain("corp.internal")
    .ndots(1);
```

Le constructeur complet se résume à `new`, `system`, `nameserver`, `nameserver_ip`,
`timeout_ms`, `retries`, `search_domain`, `ndots`, `use_tcp` — c'est
tout. Il n'y a pas de validation DNSSEC ni de cache par résolveur.

### Types d'enregistrements {#record-types}

**Les méthodes de requête de `Resolver` sont SYNCHRONES.** Toute la surface
asynchrone du module tient en trois fonctions libres — `lookup_host_async`,
`lookup_addr_async`, `resolve_async` — et aucune d'elles ne prend de
`Resolver`. Appelez les méthodes ci-dessous directement, ou déportez l'appel hors de
l'exécuteur vous-même.

```verum
// A + AAAA ensemble — il n'y a pas de lookup_a / lookup_aaaa séparés
let ips = resolver.lookup("example.com")?;              // List<IpAddr>

// MX — priorité appariée avec l'hôte d'échange
let mxs = resolver.lookup_mx("example.com")?;           // List<(Int, Text)>
for (priority, exchange) in &mxs { print(f"{priority} {exchange}"); }

// TXT
let txts = resolver.lookup_txt("_dmarc.example.com")?;  // List<Text>

// SRV — UN seul nom, déjà assemblé ; pas (service, proto, domain)
let srv = resolver.lookup_srv("_imap._tcp.example.com")?;
// List<(Int, Int, Int, Text)> — priorité, poids, port, cible

// NS
let ns = resolver.lookup_ns("example.com")?;            // List<Text>

// PTR — inverse
let name = resolver.lookup_ptr(&addr)?;                 // Text
```

CNAME et SOA n'ont pas de méthode dédiée. Passez par `query`,
qui est la forme générale :

### Type de requête arbitraire {#arbitrary-query-type}

```verum
let entries = resolver.query("example.com", DnsRecordType.A)?;
// List<DnsRecordEntry> — chacun est { record: DnsRecord, ttl: Int }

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

`DnsRecordType` vaut `A | AAAA | CNAME | MX | TXT | NS | PTR | SRV | SOA |
ANY`. Notez que l'enregistrement porte un TTL à ses côtés — l'entrée est la paire,
pas l'enregistrement seul.

## Mise en cache {#caching}

:::danger{title="Il n'y a pas de cache"}

`grep -ci cache core/net/dns.vr` → **0**. Chaque
requête part vers un serveur de noms.

Cette section documentait auparavant `cache_clear()`,
`cache_invalidate(host)`, `cache_stats()` avec un `hit_rate`, un constructeur
`Resolver.new().cache_capacity(0)` pour des tests déterministes, et
un chiffre « ~50 ns (une recherche dans une table de hachage) » pour un succès de cache. Aucun de ces
noms n'existe, donc rien de tout cela n'a été mesuré — un chiffre de performance
attaché à un mécanisme absent est le signe le plus clair qu'une page a
dérivé par rapport à sa bibliothèque.

Si vous avez besoin d'un cache, conservez vous-même les résultats : `lookup` renvoie une
`List<IpAddr>` et `query` renvoie `List<DnsRecordEntry>` dont le champ `ttl`
est la valeur sur laquelle un cache indexera son expiration.

:::

## DNS-over-HTTPS (DoH) {#dns-over-https-doh}

:::caution{title="Non livré"}
`DnsTransport` et `with_transport` n'existent pas, et le fichier n'a pas
du tout de versant HTTPS :

```
grep -rlE 'DnsTransport|with_transport' core/ --include='*.vr' | wc -l  # 0
grep -cEi 'doh|dns-query|https' core/net/dns.vr                         # 0
```

`Resolver` est réel (`grep -n 'type Resolver' core/net/dns.vr`) ; son
constructeur propose `nameserver`, `nameserver_ip`,
`timeout_ms`, `retries`, `search_domain`, `ndots` et `use_tcp` — du simple
UDP avec repli TCP. La forme ci-dessous montre à quoi ressemblerait un transport
DoH.
:::

Un transport DoH ressemblerait à la forme ci-dessous. Elle n'est pas appelable :
ni `DnsTransport` ni `with_transport` n'existe, et la phrase
qui figurait autrefois en dessous — selon laquelle DoH réutilise le pool HTTPS du processus
pour l'authentification au niveau connexion — était une affirmation à propos d'un mécanisme
sans aucun code derrière.

```verum
// FORME UNIQUEMENT — ne compile pas. Rien ici n'est déclaré.
let resolver = Resolver.new()
    .with_transport(DnsTransport.Https {
        endpoint: url#"https://cloudflare-dns.com/dns-query",
        ech: true,                       // Encrypted Client Hello
    });
```

Ce que `Resolver` propose réellement est du simple UDP avec repli TCP :
`.nameserver(&addr)`, `.nameserver_ip(ip)`, `.timeout_ms(ms)`,
`.retries(n)`, `.search_domain(d)`, `.ndots(n)`, `.use_tcp(bool)`.

## Assistants de validation {#validation-helpers}

Évitez d'émettre une requête DNS pour quelque chose qui est déjà un littéral IP
ou un nom manifestement invalide :

```verum
fn should_resolve(input: &Text) -> Bool {
    !is_ip_address(input) &&
    is_valid_domain(input) &&
    input.len() <= 253                     // longueur max d'un FQDN
}

if should_resolve(host) {
    lookup_host_async(host).await
} else if is_ip_address(host) {
    Result.Ok([parse_ip(host)?])    // déjà une IP
} else {
    Result.Err(DnsError.InvalidName)
}
```

## Résolution en masse avec contre-pression {#bulk-resolution-with-backpressure}

Vous résolvez des milliers de noms d'hôtes ? Bornez la concurrence avec un
`Semaphore` et une `nursery` :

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

## Erreurs DNS {#dns-errors}

| Variante de `DnsError`  | Signification                                 |
|-------------------------|-----------------------------------------------|
| `NoRecords`             | La requête a réussi mais n'a renvoyé aucun enregistrement. |
| `NxDomain`              | Le serveur de noms indique que le domaine n'existe pas. |
| `ServFail`              | Défaillance transitoire du serveur de noms. Réessayez. |
| `Refused`               | Le serveur de noms a refusé de répondre (politique). |
| `Timeout`               | Aucune réponse dans le délai configuré.       |
| `InvalidName`           | Nom d'hôte syntaxiquement invalide.           |
| `InvalidResponse`       | Réponse mal formée provenant du serveur.      |
| `DnssecValidationFailed`| DNSSEC activé et échec de validation.         |
| `Transport(e)`          | Erreur d'E/S sous-jacente.                    |

## Tests {#testing}

:::caution{title="Non livré"}
`MockResolver` n'existe pas — zéro déclaration dans `core/` — et
`Resolver` n'est pas un contexte, de sorte que le `provide Resolver = mock in { … }`
que montrait auparavant cette section n'aurait pas pu être écrit non plus. Les deux
moitiés de l'exemple nommaient une machinerie sans aucun code derrière.
:::

`Resolver` est une valeur, donc un test le pointe vers un serveur de noms qu'il
contrôle plutôt que de substituer le type :

```verum
// Un résolveur pointé vers un serveur de noms de test sur la boucle locale. `retries`
// et `timeout_ms` empêchent un test de se bloquer lorsque le serveur de test est arrêté.
let resolver = Resolver.new()
    .nameserver_ip(Ipv4Addr.new(127, 0, 0, 1))
    .timeout_ms(200)
    .retries(0)
    .use_tcp(false);

match resolver.lookup(&"example.com") {
    Result.Ok(ips)  => assert(ips.len() > 0),
    // Exécutez contre une boucle locale sans rien à l'écoute et l'erreur n'est
    // PAS `Timeout` — mesuré. Filtrez sur la variante réellement attendue
    // plutôt que de supposer qu'un port mort produit un délai d'expiration.
    Result.Err(err) => print(f"lookup failed: {err}"),
}
```

Les fonctions libres (`lookup_host`, `lookup_addr`, `resolve`) lisent la
configuration système et ne peuvent être dirigées nulle part, si bien qu'un test qui
ne doit pas toucher le réseau utilise un `Resolver` et ses méthodes.

## Voir aussi {#see-also}

- **[`stdlib/net`](/fr/docs/stdlib/net)** — API complète du résolveur et types
  d'enregistrements.
- **[Serveur d'écho TCP](/fr/docs/cookbook/tcp)** — utilise la résolution
  `ToSocketAddrs`.
- **[Client HTTP](/fr/docs/cookbook/http-client)** — qui utilise DNS
  sous le capot.
- **[Résilience](/fr/docs/cookbook/resilience)** — réessais / coupe-circuit
  autour des appels DNS.
