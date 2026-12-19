---
title: Resolución DNS
description: Resuelve nombres de host — A, AAAA, MX, TXT, SRV, CNAME, PTR — con almacenamiento en caché y resolutores personalizados.
locale: "es"
canonicalId: "cookbook/dns"
canonicalSha256: "e794260b973e16bd"
slug: "/es/docs/cookbook/dns"
---

# Resolución DNS {#dns-lookup}

Verum incluye un cliente DNS en Verum puro (RFC 1035 sobre UDP + respaldo TCP)
cuya implementación de protocolo no requiere `getaddrinfo` de libc.
La ruta subyacente de sockets del intérprete anfitrión puede usar libc; el transporte
AOT generado debe obedecer la [frontera estricta de destino](/es/docs/architecture/no-libc-architecture).
El cliente participa en el tiempo de ejecución asíncrono y respeta la cancelación,
los tiempos límite y la concurrencia estructurada.

## Resolución directa {#forward-resolution}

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

Salida:

```
example.com -> 93.184.216.34
example.com -> 2606:2800:220:1:248:1893:25c8:1946
```

`lookup_host_async(host)` devuelve **todos** los registros A + AAAA como una
`List<IpAddr>`. Las formas específicas de familia son SÍNCRONAS — no existen
`lookup_host_v4_async` ni `lookup_host_v6_async`:

```verum
lookup_host_v4(host)      // Result<List<Ipv4Addr>, DnsError>
lookup_host_v6(host)      // Result<List<Ipv6Addr>, DnsError>
```

Toda la superficie asíncrona de `core.net.dns` son tres funciones libres:
`lookup_host_async`, `lookup_addr_async` y `resolve_async`. Todo lo
demás, incluido cada método de `Resolver`, es síncrono.

## Resolución inversa (PTR) {#reverse-resolution-ptr}

```verum
let addr = IpAddress.V4(Ipv4Addr.new(1, 1, 1, 1));
match lookup_addr_async(&addr).await {
    Result.Ok(name) => print(f"{addr} -> {name}"),
    Result.Err(e)   => eprint(f"dns: {e:?}"),
}
// Salida: 1.1.1.1 -> one.one.one.one
```

Las búsquedas PTR están limitadas por tasa en la mayoría de resolutores públicos. Reintenta con
retroceso exponencial si necesitas resolución inversa masiva — véase
[Resiliencia](/es/docs/cookbook/resilience).

## Resolver para `connect()` {#resolve-for-connect}

```verum
let addrs: List<SocketAddr> =
    resolve_async("example.com", 443).await?;

let stream = TcpStream.connect_addr_async(&addrs[0]).await?;
```

`TcpStream.connect_async` ya es genérico sobre cualquier tipo que
implemente `ToSocketAddrs`, así que en la mayor parte del código nunca llamas a
`resolve_async` directamente:

```verum
// DNS implícito + connect:
let stream = TcpStream.connect_async("example.com:443").await?;
```

Internamente, `ToSocketAddrs` resuelve el nombre, prueba cada
dirección resultante en orden (IPv6 primero por defecto) y devuelve el
primer socket con éxito.

### Conexión happy-eyeballs {#happy-eyeballs-connect}

:::caution{title="No distribuido"}
Happy-eyeballs (RFC 8305 — competir IPv4 e IPv6 con ventaja inicial para
v6) **no está implementado**. Ni
`TcpStream.connect_happy_eyeballs_async` ni `HappyEyeballsOptions`
existen en `core/`.

Lo que se distribuye hoy prueba las direcciones resueltas **en orden**, IPv6 primero,
y devuelve el primer socket que conecta:

```verum
// Síncrono y asíncrono; ambos resuelven mediante `ToSocketAddrs`
// y recorren la lista de direcciones secuencialmente.
let stream = TcpStream.connect(("example.com", 443))?;
let stream = TcpStream.connect_async(("example.com", 443)).await?;
```

La diferencia práctica está en el caso de fallo: un recorrido secuencial paga el
tiempo límite de conexión completo sobre una dirección IPv6 inalcanzable antes de probar
IPv4, que es precisamente la latencia que happy-eyeballs busca eliminar. Si necesitas
el comportamiento competitivo ahora, ejecuta ambas conexiones bajo `select` tú mismo.
:::

## Resolutor personalizado {#custom-resolver}

Usa un `Resolver` cuando necesites:

- Un conjunto específico de servidores de nombres.
- Un tiempo límite o presupuesto de reintentos distinto al predeterminado.
- Una caché separada del resto de tu proceso.
- Tipos de registro más allá de A/AAAA.

```verum
let resolver = Resolver.new()
    .nameserver_ip(Ipv4Addr.new(1, 1, 1, 1))   // Cloudflare
    .nameserver_ip(Ipv4Addr.new(8, 8, 8, 8))   // Google
    .timeout_ms(3_000)
    .retries(2)
    .use_tcp(false)          // UDP primero, respaldo TCP si se trunca
    .search_domain("corp.internal")
    .ndots(1);
```

El constructor completo es `new`, `system`, `nameserver`, `nameserver_ip`,
`timeout_ms`, `retries`, `search_domain`, `ndots`, `use_tcp`: eso es
todo. No hay validación DNSSEC ni caché por resolutor.

### Tipos de registro {#record-types}

**Los métodos de consulta de `Resolver` son SÍNCRONOS.** Toda la
superficie asíncrona del módulo son tres funciones libres — `lookup_host_async`,
`lookup_addr_async`, `resolve_async` — y ninguna de ellas recibe un
`Resolver`. Llama a los métodos siguientes directamente o saca tú mismo la llamada
del ejecutor.

```verum
// A + AAAA juntos — no hay lookup_a / lookup_aaaa por separado
let ips = resolver.lookup("example.com")?;              // List<IpAddr>

// MX — prioridad emparejada con el host de intercambio
let mxs = resolver.lookup_mx("example.com")?;           // List<(Int, Text)>
for (priority, exchange) in &mxs { print(f"{priority} {exchange}"); }

// TXT
let txts = resolver.lookup_txt("_dmarc.example.com")?;  // List<Text>

// SRV — UN solo nombre ya ensamblado; no (servicio, protocolo, dominio)
let srv = resolver.lookup_srv("_imap._tcp.example.com")?;
// List<(Int, Int, Int, Text)> — prioridad, peso, puerto, destino

// NS
let ns = resolver.lookup_ns("example.com")?;            // List<Text>

// PTR — inversa
let name = resolver.lookup_ptr(&addr)?;                 // Text
```

CNAME y SOA no tienen método dedicado. Accede a ellos mediante `query`,
que es la forma general:

### Tipo de consulta arbitrario {#arbitrary-query-type}

```verum
let entries = resolver.query("example.com", DnsRecordType.A)?;
// List<DnsRecordEntry> — cada elemento es { record: DnsRecord, ttl: Int }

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

`DnsRecordType` es `A | AAAA | CNAME | MX | TXT | NS | PTR | SRV | SOA |
ANY`. Observa que el registro lleva un TTL al lado: la entrada es el par,
no el registro solo.

## Almacenamiento en caché {#caching}

:::danger{title="No hay caché"}

`grep -ci cache core/net/dns.vr` → **0**. Cada
consulta va a un servidor de nombres.

Esta sección documentaba anteriormente `cache_clear()`,
`cache_invalidate(host)`, `cache_stats()` con un `hit_rate`, un
constructor `Resolver.new().cache_capacity(0)` para pruebas deterministas y
una cifra de «~50 ns (una búsqueda en mapa hash)» para un acierto de caché. Ninguno de esos
nombres existe, así que nada de eso se midió: una cifra de rendimiento
atribuida a un mecanismo inexistente es la señal más clara posible de que una página se ha
desviado de su biblioteca.

Si necesitas caché, guarda tú mismo los resultados: `lookup` devuelve una
`List<IpAddr>` y `query` devuelve `List<DnsRecordEntry>` cuyo campo `ttl`
es el valor sobre el que una caché indexaría su expiración.

:::

## DNS sobre HTTPS (DoH) {#dns-over-https-doh}

:::caution{title="No distribuido"}
`DnsTransport` y `with_transport` no existen, y el archivo no tiene
ningún apartado HTTPS en absoluto:

```
grep -rlE 'DnsTransport|with_transport' core/ --include='*.vr' | wc -l  # 0
grep -cEi 'doh|dns-query|https' core/net/dns.vr                         # 0
```

`Resolver` sí es real (`grep -n 'type Resolver' core/net/dns.vr`); su
constructor es `nameserver`, `nameserver_ip`,
`timeout_ms`, `retries`, `search_domain`, `ndots` y `use_tcp` — UDP plano
con respaldo TCP. La forma siguiente muestra qué aspecto tendría un transporte DoH.
:::

Un transporte DoH tendría el aspecto siguiente. No es invocable:
ni `DnsTransport` ni `with_transport` existen, y la frase
que solía aparecer debajo — que DoH reutiliza el pool HTTPS del proceso
para autenticación a nivel de conexión — era una afirmación sobre un mecanismo
sin código detrás.

```verum
// SOLO FORMA — no compila. Nada aquí está declarado.
let resolver = Resolver.new()
    .with_transport(DnsTransport.Https {
        endpoint: url#"https://cloudflare-dns.com/dns-query",
        ech: true,                       // Encrypted Client Hello
    });
```

Lo que `Resolver` sí ofrece es UDP plano con respaldo TCP:
`.nameserver(&addr)`, `.nameserver_ip(ip)`, `.timeout_ms(ms)`,
`.retries(n)`, `.search_domain(d)`, `.ndots(n)`, `.use_tcp(bool)`.

## Ayudantes de validación {#validation-helpers}

Evita disparar una consulta DNS para algo que ya es un literal IP
o un nombre evidentemente inválido:

```verum
fn should_resolve(input: &Text) -> Bool {
    !is_ip_address(input) &&
    is_valid_domain(input) &&
    input.len() <= 253                     // longitud máxima de FQDN
}

if should_resolve(host) {
    lookup_host_async(host).await
} else if is_ip_address(host) {
    Result.Ok([parse_ip(host)?])    // ya es una IP
} else {
    Result.Err(DnsError.InvalidName)
}
```

## Resolución masiva con contrapresión {#bulk-resolution-with-backpressure}

¿Necesitas resolver miles de nombres de host? Acota la concurrencia con un
`Semaphore` y un `nursery`:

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

## Errores DNS {#dns-errors}

| Variante de `DnsError`  | Significado                                     |
|-------------------------|-------------------------------------------------|
| `NoRecords`             | La consulta tuvo éxito, pero no devolvió registros. |
| `NxDomain`              | El servidor de nombres indica que el dominio no existe. |
| `ServFail`              | Fallo transitorio del servidor de nombres. Reintentar. |
| `Refused`               | El servidor de nombres rechazó responder (política). |
| `Timeout`               | Sin respuesta dentro del tiempo límite configurado. |
| `InvalidName`           | Nombre de host sintácticamente inválido.        |
| `InvalidResponse`       | Respuesta mal formada del servidor.             |
| `DnssecValidationFailed`| DNSSEC habilitado y la validación falló.        |
| `Transport(e)`          | Error subyacente de E/S.                        |

## Pruebas {#testing}

:::caution{title="No distribuido"}
`MockResolver` no existe — cero declaraciones en `core/` — y
`Resolver` no es un contexto, de modo que el `provide Resolver = mock in { … }`
que solía mostrar esta sección tampoco podría haberse escrito. Ambas
mitades del ejemplo nombraban maquinaria sin código detrás.
:::

`Resolver` es un valor, así que una prueba apunta uno a un servidor de nombres que
controla en lugar de sustituir el tipo:

```verum
// Un resolutor apuntado a un servidor de nombres de prueba en loopback. `retries`
// y `timeout_ms` evitan que una prueba quede colgada cuando el fixture está caído.
let resolver = Resolver.new()
    .nameserver_ip(Ipv4Addr.new(127, 0, 0, 1))
    .timeout_ms(200)
    .retries(0)
    .use_tcp(false);

match resolver.lookup(&"example.com") {
    Result.Ok(ips)  => assert(ips.len() > 0),
    // Ejecutado contra un loopback sin nada escuchando, el error
    // NO es `Timeout` (comprobado). Haz coincidir la variante que realmente esperas
    // en lugar de asumir que el timeout es lo que produce un puerto muerto.
    Result.Err(err) => print(f"lookup failed: {err}"),
}
```

Las funciones libres (`lookup_host`, `lookup_addr`, `resolve`) leen la
configuración del sistema y no pueden apuntarse a ningún otro sitio, por lo que una prueba que
no deba tocar la red usa un `Resolver` y sus métodos.

## Véase también {#see-also}

- **[`stdlib/net`](/es/docs/stdlib/net)** — API completa de resolutor y tipos de
  registro.
- **[Servidor de eco TCP](/es/docs/cookbook/tcp)** — usa resolución con
  `ToSocketAddrs`.
- **[Cliente HTTP](/es/docs/cookbook/http-client)** — que usa DNS
  internamente.
- **[Resiliencia](/es/docs/cookbook/resilience)** — reintentos y disyuntores
  alrededor de llamadas DNS.
